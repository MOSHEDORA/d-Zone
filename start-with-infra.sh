#!/usr/bin/env bash
set -euo pipefail

# Starts D-Zone together with Apache Kafka (KRaft), Apache Solr 9, and PostgreSQL.
if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required to start Kafka + Solr + Postgres alongside D-Zone."
  exit 1
fi

echo "Starting PostgreSQL, Apache Kafka, Apache Solr, and D-Zone..."
docker compose up --build "$@"
