# Phase 7 tech spec · Accounts, roles, approvals and notifications

## Cognito setup (us-east-1)

- User pool `aarohan-users`: sign-in with email; Google identity provider (client id and secret from the team's Google Cloud project, D-39); hosted UI domain `aarohan-<env>.auth.us-east-1.amazoncognito.com`, or Amplify Auth's own UI components.
- Callback URLs: the Amplify domain and `http://localhost:5173`.
- Groups: `citizen`, `hospital_staff`, `hospital_admin`, `district_officer`, `health_authority`, `super_admin`.
- Custom attributes: `custom:scopeId`, `custom:status`, `custom:lang`.
- Triggers:
  - **Post-confirmation:** create the `Users` item with `status=new`.
  - **Pre-token-generation:** add `role`, `scopeId` and `status` claims from `Users` so APIs don't need a lookup.
- Seed one `super_admin` user at deploy through a custom resource or a one-off script.

## Identity port

| Profile | Adapter |
| --- | --- |
| `aws` | Verify Cognito JWT (JWKS cached) |
| `local` | Dev JWT signed with a local key; `/dev/login?role=hospital_staff&scopeId=UP-KNP-H01` issues one |

## Cedar

`services/core/aarohan_core/policies/aarohan.cedar` (shipped inside the core package) uses entity types `User` (attributes `role`, `scopeId`, `status`), `Household`, `Hospital` (`districtId`, `stateId`), `District` (`stateId`) and `Report`. Example policies:

```cedar
// Hospital staff and admins update capacity only for their own approved hospital
permit (principal, action == Action::"updateCapacity", resource is Hospital)
when { principal.status == "approved"
       && (principal.role == "hospital_staff" || principal.role == "hospital_admin")
       && principal.scopeId == resource.hospitalId };

// District officers read anything in their district
permit (principal, action in [Action::"readCapacity", Action::"readTransfers", Action::"readSos"], resource is Hospital)
when { principal.status == "approved" && principal.role == "district_officer"
       && principal.scopeId == resource.districtId };

// Health authority is read-only for its state
permit (principal, action in Action::"readGroup", resource)
when { principal.status == "approved" && principal.role == "health_authority"
       && resource has stateId && principal.scopeId == resource.stateId };

forbid (principal, action, resource) when { principal.status != "approved" && principal.role != "citizen" };
```

`services/core/aarohan_core/authz.py` loads the policies once per Lambda container and evaluates with `cedarpy`.

## APIs (`services/accounts/`, `services/notify/`)

| Method | Path | Who | Purpose |
| --- | --- | --- | --- |
| GET | `/me` | any | Profile, role, status, scope |
| PATCH | `/me` | any | Name, language |
| POST | `/applications` | signed-in user with `status=new` | Apply for a health role |
| GET | `/applications/me` | applicant | Application status |
| DELETE | `/applications/me` | applicant | Withdraw |
| GET | `/applications?type&status` | hospital admin (staff for own hospital), super-admin (others) | Approval queue |
| POST | `/applications/{id}/approve` | as above | Approve |
| POST | `/applications/{id}/reject` | as above | Reject with reason |
| POST | `/users/{id}/suspend` | hospital admin (own staff), super-admin | Suspend |
| GET | `/notifications` | any | Paginated list |
| POST | `/notifications/{id}/read`, `/notifications/read-all` | any | Mark read |
| GET, PUT | `/me/preferences` | any | Channel choices per category |
| POST, DELETE | `/me/push-subscriptions` | any | Register or remove a Web Push subscription |

## Notification pipeline

1. A service publishes an event `{type, scope, payload, idempotencyKey}` to SNS topic `events`.
2. The `notify` Lambda (subscribed through SQS for retries and a dead-letter queue) resolves recipients:
   - `sos.created` → household contacts + approved staff/admin of the nearest hospital.
   - `transfer.requested` → receiving hospital staff/admin.
   - `surge.alert` → hospital admin and staff, district officer, health authority (D-25).
   - `application.submitted` → the approver.
   - `shift.missed` → that hospital's staff and admin.
3. For each recipient: write `Notifications` item (in-app), then push (`pywebpush`, VAPID) and email (SES template) according to preferences.
4. Failed push subscriptions (HTTP 404/410) are deleted.

Email templates live in `services/notify/templates/{event}.{lang}.html` and are rendered with Jinja2.

## Data

Tables: `Users`, `Applications`, `AuditLog`, `Notifications`, `Preferences`, `PushSubscriptions` (definitions in `docs/02-data-model.md`).

## Local profile

- Identity: dev JWT.
- SNS: LocalStack, or the in-process event bus adapter.
- Email: printed to the console and visible on a `/dev/inbox` page.
- Push: works locally in Chrome with the VAPID dev keys.
