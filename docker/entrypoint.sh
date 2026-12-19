#!/bin/sh
set -e
node scripts/migrate.mjs
node scripts/storage-init.mjs
exec node server.js
