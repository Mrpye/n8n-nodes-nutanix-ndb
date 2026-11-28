# n8n-nodes-nutanix-ndb

This community node connects [n8n](https://n8n.io/) to Nutanix Database Service (NDB). Use it to manage databases, clones, time machines, snapshots, and other NDB resources through the NDB REST API.

## Installation

For a self-hosted n8n instance, follow the [community node installation instructions](https://docs.n8n.io/integrations/community-nodes/installation-and-management/) and enter `n8n-nodes-nutanix-ndb` as the npm package name. Installation from npm requires the package to be published.

Unverified community nodes require self-hosted n8n. Only verified community nodes are available through the nodes panel on n8n Cloud.

## Credentials

You need an NDB server reachable from your n8n instance and credentials authorized for the operations you want to run.

1. In the Nutanix NDB node, choose **Basic Auth** or **API Token** under **Authentication**.
2. Create the corresponding credential and enter the **NDB URL**, for example `https://ndb.example.com` or `https://ndb.example.com/era/v0.9`. Do not include a different path, query parameters, or embedded credentials.
3. For **Basic Auth**, enter your NDB username and password. For **API Token**, enter the complete **Authorization Header** value, including any prefix required by your NDB authentication method.
4. Save the credential and select it in the node.

Use HTTPS with a certificate trusted by the n8n host. The current node does not provide an option to bypass certificate validation.

## Operations

The node exposes operations from the NDB REST API v0.9 for these resources:

| Resource | Examples |
| --- | --- |
| Alert | List, retrieve, and update alerts and policies |
| Clone | List, retrieve, update, refresh, and deregister clones |
| Cluster | List, retrieve, update, and delete clusters |
| Database | List, retrieve, provision, register, update, restore, and deregister databases |
| Database Server | List, retrieve, provision, register, update, patch, and deregister servers |
| Database Server Physical Cluster | List, retrieve, provision, register, update, patch, and deregister server clusters |
| NDB Resource | Manage networks and IP address pools |
| Operation | List operations and retrieve operation definitions |
| Profile | Manage profiles and profile versions |
| SLA | List, retrieve, create, update, and delete SLAs |
| Snapshot | List and retrieve snapshots and protected files |
| Tag | List, create, update, and delete tags |
| Time Machine | Manage time machines, take and delete snapshots, create clones, and perform log catch-up operations |

Available operations and their required fields depend on the selected resource. See the [NDB API reference](https://www.nutanix.dev/api-reference/ndb/) for endpoint details and request schemas; the reference may describe operations beyond those included in this package.

## Usage

### Example: list databases

1. Create a workflow with a **Manual Trigger** followed by a **Nutanix NDB** node.
2. Select your authentication method and credential.
3. Set **Resource** to **Database** and **Operation** to **Get all Databases**.
4. Optionally add fields under **Filters**, such as **Detailed**, to request additional information.
5. Execute the workflow and inspect the node output.

For operations with a **JSON Body** field, provide a valid JSON object matching the schema named in the field description. The bulk alert update operation expects a JSON array instead. Required path parameters are shown as separate fields; optional query and header parameters are available under **Filters**.

## Compatibility

This package targets the NDB REST API v0.9. A minimum supported n8n version and tested n8n/NDB version matrix have not yet been established.

## Resources

- [NDB API reference](https://www.nutanix.dev/api-reference/ndb/)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
- [n8n node verification guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/verification-guidelines/)
- [n8n node UX guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines/)
