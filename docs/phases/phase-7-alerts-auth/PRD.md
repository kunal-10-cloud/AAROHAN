# Phase 7 PRD · Accounts, roles, approvals and notifications

| Field | Value |
| --- | --- |
| Priority | P0 (sign-in is now required for everyone, D-08) |
| Owner | Person A (backend); Person B for sign-in, approval and notification screens |
| Time box | 5 h |
| Depends on | Phase 0 contracts; Google Cloud OAuth client (D-39); AWS account (D-35) |
| Consumers | Every other phase (identity, permissions, notifications) |
| Decisions applied | D-08, D-09, D-11 to D-15, D-22, D-25, D-26, D-30, D-36, D-40 |

## 1. Problem

Aarohan holds health conditions of families and operational data of hospitals. Every user must be identified, each of six roles must see only what it should, people who claim to be hospital admins or officials must be verified, and the right people must hear about the right events quickly, without SMS.

## 2. Goal

One sign-in for every role (Google or email), a verified approval chain for health-system roles, permissions enforced as Cedar policies on every request, and a notification service that delivers in-app, browser push and email.

## 3. Non-goals

- SMS, WhatsApp, IVR (D-26).
- Phone-number sign-in.
- Single sign-on with government identity systems.

## 4. Roles and approval chain

| Role | Signs up as | Approved by | Scope attribute |
| --- | --- | --- | --- |
| Citizen | "For my family" | nobody (immediate) | `householdId` |
| Hospital admin | "I run a hospital" | Platform super-admin | `hospitalId` |
| Hospital staff | "I work at a hospital" | That hospital's admin | `hospitalId` |
| District officer | "I'm a district health officer" | Platform super-admin | `districtId` |
| Health authority | "I'm with the state health department" | Platform super-admin | `stateId` |
| Platform super-admin | seeded at deploy | n/a | all |

A hospital can have staff approved only once it has an approved admin. If a hospital has no admin yet, staff requests wait (open question Q-17).

## 5. User stories

| ID | As | I want | So that |
| --- | --- | --- | --- |
| P7-US1 | any user | to sign in with Google or with email and password | I don't need another password if I don't want one |
| P7-US2 | a hospital admin | to register my hospital and be verified | my staff can join and my data is trusted |
| P7-US3 | a hospital admin | to approve or reject staff who say they work at my hospital | only real staff update our capacity |
| P7-US4 | a district officer or health authority | to apply and be verified | I see my district or state |
| P7-US5 | the super-admin | one queue of pending admins, officers and authorities | I can approve them quickly |
| P7-US6 | a pending user | to see where my application stands | I know what to expect |
| P7-US7 | any user | a notification centre and choice of push and email per category | I get what matters without noise |
| P7-US8 | hospital staff | a push and email when an SOS or transfer request arrives | I respond in time |

## 6. Functional requirements

### 6.1 Identity

| ID | Requirement |
| --- | --- |
| P7-FR1 | Amazon Cognito user pool in us-east-1 with Google as a federated identity provider and email + password (email verified by code) |
| P7-FR2 | Users who sign in with Google and later with email using the same address are linked to one user (Cognito account linking) |
| P7-FR3 | Password policy: minimum 8 characters with at least one number; account lockout handled by Cognito defaults |
| P7-FR4 | Cognito groups: `citizen`, `hospital_staff`, `hospital_admin`, `district_officer`, `health_authority`, `super_admin`; custom attributes `scopeId` and `status` (`pending`, `approved`, `rejected`, `suspended`) |
| P7-FR5 | Tokens: ID and access tokens valid 1 hour, refresh token 30 days; the website refreshes silently |

### 6.2 Applications and approvals

| ID | Requirement |
| --- | --- |
| P7-FR6 | After first sign-in a user picks a path; health roles fill an application: full name, job title, phone (for verification only, not alerts), scope (hospital, district or state from seeded lists), and a free-text note |
| P7-FR7 | A hospital-admin applicant can pick a seeded hospital or propose a new one (name, district, address, type, lat/lon by map pin) |
| P7-FR8 | Pending users see only a status page; they can withdraw and re-apply |
| P7-FR9 | Approvers see a queue with applicant details, and approve or reject with a required reason on rejection |
| P7-FR10 | Approval adds the user to the group, sets `scopeId` and `status=approved`, and emails the applicant |
| P7-FR11 | A hospital admin can suspend or remove their staff; the super-admin can suspend anyone |
| P7-FR12 | Every approval, rejection and suspension is written to an audit log (who, whom, when, reason) |

### 6.3 Authorisation

| ID | Requirement |
| --- | --- |
| P7-FR13 | Permissions from the master PRD matrix are written as Cedar policies in `contracts/policies/` |
| P7-FR14 | Every API Lambda calls `AuthzPort.is_allowed(principal, action, resource)` before acting; denied calls return 403 with no data |
| P7-FR15 | API Gateway JWT authorizer rejects missing or invalid tokens with 401 before the Lambda runs |

### 6.4 Notifications (D-26)

| ID | Requirement |
| --- | --- |
| P7-FR16 | Services publish events to one SNS topic `events` (for example `sos.created`, `transfer.requested`, `surge.alert`, `account.approved`) |
| P7-FR17 | A notification Lambda resolves recipients by role and scope, applies preferences, and writes one in-app notification per recipient |
| P7-FR18 | Browser push via the Web Push standard (VAPID keys in Secrets Manager); users opt in from the browser prompt; subscriptions stored per device |
| P7-FR19 | Email via Amazon SES from a verified sender, with templates in Hindi and English |
| P7-FR20 | Users set push and email per category; SOS and account decisions can't be turned off |
| P7-FR21 | `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all`, `GET/PUT /me/preferences`, `POST/DELETE /me/push-subscriptions` |
| P7-FR22 | Delivery is at least once; each notification has an idempotency key so duplicates aren't shown |

## 7. Non-functional requirements

- Sign-in to home under 5 s on 4G.
- A notification for SOS reaches in-app and push within 10 s of the event.
- No health condition data appears in any notification sent to staff, officers or authorities.
- SES starts in sandbox mode (only verified recipients); request production access early (see risks).

## 8. Success metrics

- Every role signs in and sees only its own area in the demo.
- 0 Cedar policy test failures across the permissions matrix.

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| SES sandbox only sends to verified addresses | Verify demo addresses; request production access on day 1 |
| iPhone browser push only works for sites added to the home screen (iOS 16.4+) | In-app and email cover iPhone users; see Q-13 |
| Google OAuth consent screen in testing mode limits users to listed testers | Add demo accounts as test users, or publish the consent screen |

## 10. Open questions

| # | Question |
| --- | --- |
| Q-01 | Can one person hold two roles on one account? |
| Q-02 | Must hospital admins upload proof to be approved? |
| Q-13 | Accept the iPhone push limit? |
| Q-17 | What happens to staff applications for a hospital with no approved admin yet? |
| Q-18 | Should the super-admin be able to act as (impersonate) a user for support? |
