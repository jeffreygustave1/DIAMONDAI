# ROYES tools layer

Free only. Member tokens (GitHub fine-grained PAT, Roblox Open Cloud key,
webhook bearer) are AES-GCM encrypted server-side with `ROYES_TOOLS_KEY`
(Cloudflare Pages secret), never returned to the browser or logged.
Every write is propose -> approval card (diff preview) -> approve -> execute,
with a per-member audit log. Disconnect revokes instantly.

## GitHub OAuth (optional upgrade, needs Jeffrey)
PAT connect ships now. For one-click OAuth: register a GitHub OAuth App
(github.com/settings/developers), callback
`https://diamondchat.pages.dev/api/royes/tools/oauth/github`, scopes
`repo` (or fine-grained GitHub App with Contents + Pull requests), then set
Pages secrets `ROYES_GITHUB_CLIENT_ID` / `ROYES_GITHUB_CLIENT_SECRET` and add
the code-exchange route storing the token through the same seal() path.

## Roblox limits (honest)
Open Cloud can publish a place file version and manage data stores; it cannot
inject a script into a live place. Script work ships as a Rojo-style package
(default.project.json + .server.lua) the member drops into Studio, or a place
file publish when they provide one.
