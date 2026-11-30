# Security

## Reporting a vulnerability

Please report it privately. On this repository's **Security** tab, choose **Report a
vulnerability**. Do not open a public issue or pull request for it.

Include what you found, how to reproduce it, and what you think the impact is. This project is
maintained by one person on a best-effort basis; you will get a reply, and credit if you want it.

## Scope

In scope:

- The web app in `web/`, including the response headers in `web/public/_headers`.
- The exporter and sync script in `sync/`.
- The GitHub Actions workflows in `.github/workflows/`, in particular anything that would let a
  pull request reach the deploy secrets or change what gets deployed.

Out of scope:

- The data itself. Every value shown comes from PeeringDB; report wrong or sensitive records to
  PeeringDB.
- PeeringDB, Cloudflare and GitHub as services.

## What the site holds

The deployed site is static files. It has no accounts, sets no cookies and collects nothing about
visitors. It stores two display preferences in the browser's local storage.
