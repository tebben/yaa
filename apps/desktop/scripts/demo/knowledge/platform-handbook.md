# Platform handbook

How the platform team ships. Every service follows it.

## Releases

Every service ships from main. A release is a signed tag; nothing reaches customers without one.

### Production

A production deploy starts from a signed tag. The pipeline runs the smoke suite against staging first, then waits for two approvals from the service's owners.

Deploys outside working hours need the on-call lead.

### Rollback

To roll back, run the previous tag's job again. Never revert on main: the revert itself would need a release.

## Cloud

Customer data stays in the EU regions, eu-west-1 and eu-central-1. A service that needs another region asks the security team first.

| Environment | Region | Who deploys |
| --- | --- | --- |
| staging | eu-west-1 | the pipeline, on every merge |
| production | eu-west-1, eu-central-1 | the pipeline, after two approvals |
