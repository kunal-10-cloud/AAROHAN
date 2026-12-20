"""Create every DynamoDB table declared in infra/template.yaml on DynamoDB Local (single source of truth)."""
import sys
import time
from pathlib import Path

import boto3
import yaml

TEMPLATE = Path(__file__).resolve().parents[1] / "infra" / "template.yaml"
PREFIX = "aarohan-dev-"


class CfnLoader(yaml.SafeLoader):
    pass


# CloudFormation short tags (!Sub, !Ref, ...) just need to parse; we rebuild names ourselves.
CfnLoader.add_multi_constructor("!", lambda loader, suffix, node: None)


def table_specs():
    resources = yaml.load(TEMPLATE.read_text(), Loader=CfnLoader)["Resources"]
    for logical_id, res in resources.items():
        if res["Type"] != "AWS::DynamoDB::Table":
            continue
        p = res["Properties"]
        spec = {
            "TableName": PREFIX + logical_id.removesuffix("Table"),
            "BillingMode": "PAY_PER_REQUEST",
            "AttributeDefinitions": p["AttributeDefinitions"],
            "KeySchema": p["KeySchema"],
        }
        if "GlobalSecondaryIndexes" in p:
            spec["GlobalSecondaryIndexes"] = p["GlobalSecondaryIndexes"]
        yield spec


def main(endpoint="http://localhost:8000"):
    ddb = boto3.client("dynamodb", endpoint_url=endpoint, region_name="us-east-1",
                       aws_access_key_id="local", aws_secret_access_key="local")
    for attempt in range(20):  # DynamoDB Local needs a few seconds after `docker compose up`
        try:
            existing = set(ddb.list_tables()["TableNames"])
            break
        except Exception as e:  # botocore raises EndpointConnectionError/ConnectionClosedError while it boots
            if attempt == 19:
                raise
            print("waiting for DynamoDB Local:", type(e).__name__)
            time.sleep(1)
    for spec in table_specs():
        if spec["TableName"] in existing:
            print("exists ", spec["TableName"])
            continue
        ddb.create_table(**spec)
        print("created", spec["TableName"])


if __name__ == "__main__":
    main(*sys.argv[1:])
