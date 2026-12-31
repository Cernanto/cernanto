-- Copyright (c) 2026 Cernanto.
-- SPDX-License-Identifier: Apache-2.0

-- Only runs when Docker initializes this project's empty Postgres volume.
\set ON_ERROR_STOP on
\set app_password `cat /run/secrets/postgres-agent`
\set fhir_password `cat /run/secrets/spring.datasource.password`
CREATE ROLE solution_agent LOGIN PASSWORD :'app_password';
CREATE ROLE hapi LOGIN PASSWORD :'fhir_password';
CREATE DATABASE hapi OWNER hapi;
REVOKE CONNECT ON DATABASE hapi FROM PUBLIC;
REVOKE CONNECT ON DATABASE solutions FROM PUBLIC;
REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;
REVOKE CONNECT ON DATABASE template1 FROM PUBLIC;
GRANT CONNECT ON DATABASE solutions TO solution_agent;

-- The Postgres example can create temporary exercise tables in its own schema.
CREATE SCHEMA solution_agent AUTHORIZATION solution_agent;
CREATE SCHEMA demo;
GRANT USAGE ON SCHEMA demo TO solution_agent;
ALTER DEFAULT PRIVILEGES IN SCHEMA demo GRANT SELECT ON TABLES TO solution_agent;
