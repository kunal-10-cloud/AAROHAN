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


def query(name: str, pk_name: str, pk: str, sk_between: tuple[str, str] | None = None) -> list[dict]:
    """All items for one partition key, optionally with sort key `ts` between two values (inclusive)."""
    from boto3.dynamodb.conditions import Key

    cond = Key(pk_name).eq(pk)
    if sk_between:
        cond &= Key("ts").between(*sk_between)
    items, kwargs = [], {"KeyConditionExpression": cond}
    while True:
        page = table(name).query(**kwargs)
        items += page["Items"]
        if "LastEvaluatedKey" not in page:
            return items
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]
