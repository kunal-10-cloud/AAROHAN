"""DynamoDB access. The same code talks to AWS or DynamoDB Local; only the endpoint differs."""
from functools import cache

import boto3

from aarohan_core.config import settings


@cache
def _resource():
    s = settings()
    kwargs = {"region_name": s["AWS_REGION"]}
    if s["DYNAMODB_ENDPOINT"]:
        # DynamoDB Local accepts any credentials; AWS uses the normal credential chain.
        kwargs |= {"endpoint_url": s["DYNAMODB_ENDPOINT"], "aws_access_key_id": "local", "aws_secret_access_key": "local"}
    return boto3.resource("dynamodb", **kwargs)


def table(name: str):
    """Table by logical name, e.g. table("Readings") -> aarohan-dev-Readings."""
    return _resource().Table(settings()["TABLE_PREFIX"] + name)


def query(name: str, pk_name: str, pk: str, sk_between: tuple[str, str] | None = None, sk_name: str = "ts") -> list[dict]:
    """All items for one partition key, optionally with the sort key between two values (inclusive)."""
    from boto3.dynamodb.conditions import Key

    cond = Key(pk_name).eq(pk)
    if sk_between:
        cond &= Key(sk_name).between(*sk_between)
    items, kwargs = [], {"KeyConditionExpression": cond}
    while True:
        page = table(name).query(**kwargs)
        items += page["Items"]
        if "LastEvaluatedKey" not in page:
            return items
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def plain(obj):
    """Decimal -> int/float, recursively (boto3 returns numbers as Decimal)."""
    from decimal import Decimal

    if isinstance(obj, Decimal):
        return int(obj) if obj == int(obj) else float(obj)
    if isinstance(obj, dict):
        return {k: plain(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [plain(v) for v in obj]
    return obj


def _ddb(obj):
    """float -> Decimal, recursively (boto3 rejects floats)."""
    import json
    from decimal import Decimal

    return json.loads(json.dumps(obj), parse_float=Decimal)


def get(name: str, key: dict) -> dict | None:
    item = table(name).get_item(Key=key).get("Item")
    return plain(item) if item else None


def put(name: str, item: dict, if_absent: str | None = None, only_if: tuple[str, str] | None = None) -> bool:
    """Write an item. With if_absent=<pk name>, refuse to overwrite and return False if it exists; with
    only_if=(attribute, value), write only while the stored item still has that value (else False)."""
    from botocore.exceptions import ClientError

    kwargs = {"ConditionExpression": f"attribute_not_exists({if_absent})"} if if_absent else {}
    if only_if:
        kwargs = {"ConditionExpression": "#a = :v", "ExpressionAttributeNames": {"#a": only_if[0]},
                  "ExpressionAttributeValues": {":v": only_if[1]}}
    try:
        table(name).put_item(Item=_ddb(item), **kwargs)
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return False
        raise
    return True


def increment(name: str, key: dict, attr: str, expires_at: int) -> int:
    """Atomically add 1 to `attr` (creating the item) and return the new value."""
    r = table(name).update_item(Key=key, UpdateExpression=f"ADD {attr} :one SET expiresAt = :exp",
                                ExpressionAttributeValues={":one": 1, ":exp": expires_at}, ReturnValues="UPDATED_NEW")
    return int(r["Attributes"][attr])


def delete(name: str, key: dict) -> None:
    table(name).delete_item(Key=key)


def scan(name: str) -> list[dict]:
    # shortcut: full table scan; fine for ~300 hospitals, switch to the byGeohash GSI when tables grow.
    items, kwargs = [], {}
    while True:
        page = table(name).scan(**kwargs)
        items += page["Items"]
        if "LastEvaluatedKey" not in page:
            return plain(items)
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def query_index(name: str, index: str, pk_name: str, pk: str, newest_first: bool = True) -> list[dict]:
    """First page (up to 1 MB) of a GSI partition, sorted by its sort key."""
    from boto3.dynamodb.conditions import Key

    page = table(name).query(IndexName=index, KeyConditionExpression=Key(pk_name).eq(pk), ScanIndexForward=not newest_first)
    return plain(page["Items"])  # shortcut: no pagination; add LastEvaluatedKey paging when an inbox exceeds 1 MB.


def transact_put(writes: list[tuple[str, dict]]) -> None:
    """Put several items (logical table name, item) atomically: all succeed or none."""
    # The resource's client serializes plain values itself (same as Table.put_item).
    prefix = settings()["TABLE_PREFIX"]
    _resource().meta.client.transact_write_items(
        TransactItems=[{"Put": {"TableName": prefix + name, "Item": _ddb(item)}} for name, item in writes])
