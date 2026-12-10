# n8n-nodes-nutanix-ndb

This community node connects [n8n](https://n8n.io/) to Nutanix Database Service (NDB). Use it to manage databases, clones, time machines, snapshots, and other NDB resources through the NDB REST API.

## Installation

For a self-hosted n8n instance, follow the [community node installation instructions](https://docs.n8n.io/integrations/community-nodes/installation-and-management/) and enter `@stretchmasterp/n8n-nodes-nutanix-ndb` as the npm package name. Installation from npm requires the package to be published.

Unverified community nodes require self-hosted n8n. Only verified community nodes are available through the nodes panel on n8n Cloud.

## Credentials

You need an NDB server reachable from your n8n instance and credentials authorized for the operations you want to run.

1. In the Nutanix NDB node, choose **Basic Auth** or **API Token** under **Authentication**.
2. Create the corresponding credential and enter the **NDB URL**, for example `https://ndb.example.com` or `https://ndb.example.com/era/v0.9`. Do not include a different path, query parameters, or embedded credentials.
3. For **Basic Auth**, enter your NDB username and password. For **API Token**, enter the complete **Authorization Header** value, including any prefix required by your NDB authentication method.
4. Save the credential and select it in the node.

Use HTTPS with a certificate trusted by the n8n host. The **Nutanix NDB Wait for Operations** node also offers **Ignore SSL Issues (Insecure)** in its Settings tab for servers with untrusted certificates. This disables certificate validation and should only be used when necessary.

## Operations

The node exposes operations from the NDB REST API v0.9 for these resources:

| Resource                         | Examples                                                                                            |
| -------------------------------- | --------------------------------------------------------------------------------------------------- |
| Alert                            | List, retrieve, and update alerts and policies                                                      |
| Clone                            | List, retrieve, update, refresh, and deregister clones                                              |
| Cluster                          | List, retrieve, update, and delete clusters                                                         |
| Database                         | List, retrieve, provision, register, update, restore, and deregister databases                      |
| Database Server                  | List, retrieve, provision, register, update, patch, and deregister servers                          |
| Database Server Physical Cluster | List, retrieve, provision, register, update, patch, and deregister server clusters                  |
| NDB Resource                     | Manage networks and IP address pools                                                                |
| Operation                        | List operations and retrieve operation definitions                                                  |
| Profile                          | Manage profiles and profile versions                                                                |
| SLA                              | List, retrieve, create, update, and delete SLAs                                                     |
| Snapshot                         | List and retrieve snapshots and protected files                                                     |
| Tag                              | List, create, update, and delete tags                                                               |
| Time Machine                     | Manage time machines, take and delete snapshots, create clones, and perform log catch-up operations |

Available operations and their required fields depend on the selected resource. See the [NDB API reference](https://www.nutanix.dev/api-reference/ndb/) for endpoint details and request schemas; the reference may describe operations beyond those included in this package.

## Usage

### Example: list databases

1. Create a workflow with a **Manual Trigger** followed by a **Nutanix NDB** node.
2. Select your authentication method and credential.
3. Set **Resource** to **Database** and **Operation** to **Get all Databases**.
4. Optionally add fields under **Filters**, such as **Detailed**, to request additional information.
5. Execute the workflow and inspect the node output.

For operations with a **JSON Body** field, provide a valid JSON object matching the schema named in the field description. The bulk alert update operation expects a JSON array instead. Required path parameters are shown as separate fields; optional query and header parameters are available under **Filters**.

### Wait for operations

The **Nutanix NDB Wait for Operations** node polls `/operations/short-info` with `hide-subops=true`. Select Basic Auth or API Token and add at least one filter: Database Server ID, Entity ID, Entity Name, Entity Type, or Operation ID. Multiple filters are sent together.

The node requests status immediately, then waits for the configured interval between retries. Retry Count is the number of retries after the first request; `0` retries indefinitely. Empty results and non-terminal statuses are retried. Pass receives the response when at least one operation matches and all have status `5`; Fail receives it immediately if any has status `4`, or when retries are exhausted. Each output item contains `response` (the NDB response) and `polling` (the `reason` and number of `attempts`). API and configuration errors stop execution unless **Continue On Fail** is enabled, in which case they go to Fail.

Waiting occurs in the running workflow process, not in n8n's persisted Wait state. Long or indefinite waits occupy an active execution and are interrupted by a restart. Input items are processed sequentially, so an indefinite wait for one item prevents later items from being processed.

## Compatibility

This package targets the NDB REST API v0.9. A minimum supported n8n version and tested n8n/NDB version matrix have not yet been established.
The wait-for-operations node requires an n8n version that provides `sleepUnlessExecutionCancelled` in `n8n-workflow`; it has been built against `n8n-workflow` 2.49.6.

## Docker image publishing

The Docker image workflow builds the node and publishes to `ghcr.io/mrpye/n8n-nodes-nutanix-ndb` on pushes to `main`, version tags (with or without a `v` prefix), and manual runs. Every image receives a `sha-<full-commit-sha>` tag; `main` also updates `latest`, and version tag pushes retain their Git tag.

Publishing uses the repository's `GITHUB_TOKEN` with package write permission. Package visibility and access are managed in GitHub Container Registry.

## Resources

- [NDB API reference](https://www.nutanix.dev/api-reference/ndb/)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
- [n8n node verification guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/verification-guidelines/)
- [n8n node UX guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines/)

```bash
npm run build

docker build --tag customizedn8n:2.42.0 .

docker volume create n8n_data

docker run -d --name n8n-private-node -p 127.0.0.1:5682:5678 -v n8n-private-node-data:/home/node/.n8n customizedn8n:2.42.0

docker create -it --name n8n2 -p 5678:5678 -e "GENERIC_TIMEZONE=Europe/London" -e "TZ=Europe/London" -e N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS=true  -v n8n_data:/home/node/.n8n sha256:c606ed246f3ba2a912f18daaf8321d1c7157e37a58d0002728ebcdf5a5a3fb8f



#reset password

npm install bcryptjs
node -e "console.log(require('bcryptjs').hashSync('Ngoch00z!', 10))"
```
