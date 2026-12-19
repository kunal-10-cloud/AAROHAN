---
name: add-endpoint
description: Add a backend route as a thin Lambda handler in services/<name>/app.py that uses aarohan_core, plus its SAM function in infra/template.yaml. Use when a ticket needs a new or changed API route.
---

# Add an endpoint

Copy the pattern in `services/sos/app.py` or `services/hospitals/app.py`. Do not invent a new one.

```python
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.adapters.dynamo import get, put, query_index, scan
from aarohan_core.http import body, resp

def handler(event, context):
    try:
        user = identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    if not is_allowed(user, "<action>", "<Entity>", <id>, <attrs>):
        return resp(403, {"error": "forbidden"})
    # validate input with a check_input() in aarohan_core.<feature>; business logic lives in core
```

- Switch on `event["routeKey"]`, for example `"POST /sos"`. The route must match `contracts/openapi.yaml` exactly.
- Validate input at the trust boundary and return 400 with `{"error": ...}`. Every error path returns the shape the contract defines.
- A new Cedar action goes in `aarohan_core.authz`. That module is shared, so ask both people to review it.
- **SAM**: add an `AWS::Serverless::Function` to `infra/template.yaml` at the end of your owner block. It needs `CodeUri: ../services/<name>/`, `Handler: app.handler`, `Layers: [!Ref CoreLayer]`, the smallest DynamoDB policies that work, and an HttpApi event per route. Copy `SosFunction`.
- Add a handler test in `services/core/tests/` (see `test_handlers_contract.py`). Then run `make lint test`.
