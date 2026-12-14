# Production New Relic audit

**13 December 2026 · [Deployment 49148352300](https://github.com/nathanielBellamy/my_website/actions/runs/49148352300) · `5f3dc04`**

GitHub reported a successful production deployment. Browser monitoring was inactive on all three public pages tested after rollout. The Go agent is expected to be inactive as well. Confirmation from the production container or New Relic account is still outstanding.

## Evidence

| Surface | Observation | Assessment |
| --- | --- | --- |
| [Marketing](https://nateschieber.dev/) | HTTP 200, loader 1.320.1, empty settings, zero collector requests | Inactive |
| [Admin sign-in](https://admin.nateschieber.dev/auth/) | HTTP 200, loader 1.320.1, empty settings, zero collector requests | Inactive |
| [Old site](https://old-site.nateschieber.dev/) | HTTP 200, loader 1.320.1, empty settings, zero collector requests | Inactive |
| Signed-in admin | Same missing build inputs as the other three apps | Expected inactive. No sign-in attempted |
| Go APM, distributed traces and agent log forwarding | Missing dedicated ingest secret. The local empty-license test returned a nil agent while serving HTTP 200 | Expected inactive. No access to production logs or account events |

A fresh Chromium page loaded each public URL and observed requests for six seconds after DOM readiness. All five loader settings and both corresponding fields in `NREUM.info` were blank. No key values were collected in the report.

## Why a green deployment missed this

- GitHub listed none of the 12 New Relic names below at repository or production environment scope. `PROD_ENV_FILE` exists. Its contents were not read. [GitHub resolves unset secrets to empty strings](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets).
- [Deploy](.github/workflows/deploy.yml#L43) substitutes the browser values before Docker builds the apps. In a temporary copy of all four templates, the workflow and Docker substitution steps populated zero of seven fields per template with missing inputs and seven of seven with synthetic inputs.
- The workflow also appends `NEW_RELIC_LICENSE_KEY=` when the dedicated secret is missing. A synthetic test with an earlier value in the environment file produced duplicate assignments. Local Compose resolved the final empty assignment. [Production startup](nixos/lifecycle/serve.sh#L14) copies these assignments into the runtime env file.
- [Go startup](backend/go/main.go#L137) registers the app as `my_website_backend` in every environment. [The agent](backend/go/monitoring/newrelic.go#L13) treats initialization failure as nonfatal. The local probe reproduced the error `license length is not 40` with the pinned Go agent. A successful initialization message alone does not establish ingestion.

## Activation checklist

Use the [GitHub production environment](https://github.com/nathanielBellamy/my_website/settings/environments) for these names. Use production-specific entities and copy browser fields from the [New Relic Browser installation snippets](https://docs.newrelic.com/docs/browser/browser-monitoring/installation/install-browser-monitoring-agent/). The current templates assume all four apps share an account, trust key, browser key and US collector settings. Check those assumptions against the snippets before deployment.

| GitHub environment secret | Source |
| --- | --- |
| `NEW_RELIC_LICENSE_KEY` | Private New Relic ingest license for Go APM |
| `NEW_RELIC_BROWSER_LICENSE_KEY` | Browser snippet `licenseKey` |
| `NEW_RELIC_ACCOUNT_ID` | Browser snippet `accountID` |
| `NEW_RELIC_TRUST_KEY` | Browser snippet `trustKey` |
| `NEW_RELIC_AGENT_ID_MARKETING` | Marketing `agentID` |
| `NEW_RELIC_APP_ID_MARKETING` | Marketing `applicationID` |
| `NEW_RELIC_AGENT_ID_ADMIN` | Signed-in admin `agentID` |
| `NEW_RELIC_APP_ID_ADMIN` | Signed-in admin `applicationID` |
| `NEW_RELIC_AGENT_ID_AUTH` | Admin sign-in `agentID` |
| `NEW_RELIC_APP_ID_AUTH` | Admin sign-in `applicationID` |
| `NEW_RELIC_AGENT_ID_OLDSITE` | Old site `agentID` |
| `NEW_RELIC_APP_ID_OLDSITE` | Old site `applicationID` |

**Before installing the private ingest key**, supply it to the backend at runtime only. The current [Dockerfile](docker/Dockerfile#L123) copies the environment directory into the final image, and [Compose](docker-compose.prod.yml) shares the generated env file with other services. Keep the private license out of frontend builds and the image. No personal API key is needed for ingestion. A [New Relic user key](https://docs.newrelic.com/docs/apis/intro-apis/new-relic-api-keys/) is only needed for API queries or configuration if using NerdGraph instead of the UI.

Recommended pipeline checks before release

1. Validate that all required production inputs are present and report missing names only. Write the backend setting exactly once.
2. Check the four compiled HTML files for nonempty, matching loader and info fields and unresolved placeholders. Separate production and local APM names so local traffic cannot masquerade as production activity.
3. Rebuild and deploy from main after provisioning. Changing GitHub secrets alone does not update deployed HTML.

## Verify ingestion after activation

Load each site, including the authenticated admin app with an authorized session, and navigate to Work to generate a backend request. Check for successful New Relic collector responses in the browser. Then check the production account for fresh events using the query builder.

```sql
FROM PageView SELECT count(*)
WHERE pageUrl LIKE 'https://nateschieber.dev/%'
   OR pageUrl LIKE 'https://admin.nateschieber.dev/%'
   OR pageUrl LIKE 'https://old-site.nateschieber.dev/%'
FACET appName SINCE 30 minutes ago
```

```sql
FROM Transaction SELECT count(*)
WHERE appName = 'my_website_backend'
FACET request.headers.host SINCE 30 minutes ago
```

Use the deployed app name if it changes. Confirm the four expected browser entities and production traffic in APM. Inspect a fresh API transaction for trace detail and related logs. If the proxy rewrites the host, verify the backend entity and deployment time before attributing traffic to production.

See [Browser NRQL examples](https://docs.newrelic.com/docs/nrql/nrql-examples/browserspa-nrql-query-examples/) and [Go agent attributes](https://docs.newrelic.com/docs/apm/agents/go-agent/instrumentation/go-agent-attributes/).
