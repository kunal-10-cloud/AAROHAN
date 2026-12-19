"""EventPort: publish internal events (e.g. surge.alert). Local keeps them in memory; AWS publishes to SNS."""
import json
import os


class LocalEvents:
    def __init__(self):
        self.published: list[tuple[str, dict]] = []

    def publish(self, event_type: str, detail: dict) -> None:
        self.published.append((event_type, detail))
        print("event", event_type, json.dumps(detail))


class SnsEvents:
    """# shortcut: untested (no AWS account yet, D-35); verify on first deploy."""

    def __init__(self, topic_arn: str):
        import boto3

        self.topic_arn, self.sns = topic_arn, boto3.client("sns")

    def publish(self, event_type: str, detail: dict) -> None:
        self.sns.publish(TopicArn=self.topic_arn, Message=json.dumps(detail),
                         MessageAttributes={"type": {"DataType": "String", "StringValue": event_type}})


def event_port():
    arn = os.environ.get("EVENTS_TOPIC_ARN")
    return SnsEvents(arn) if arn else LocalEvents()
