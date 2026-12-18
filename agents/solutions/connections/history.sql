-- Copyright (c) 2026 Cernanto.
-- SPDX-License-Identifier: Apache-2.0
-- Run once as the owner of a new pilot database. Grant each application
-- role only the tables needed for its own case history.
CREATE SCHEMA IF NOT EXISTS solution_history;

CREATE TABLE IF NOT EXISTS solution_history.deductions (
  reference text PRIMARY KEY,
  revision bigint NOT NULL CHECK (revision > 0),
  body jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS solution_history.deduction_names (
  alias text PRIMARY KEY,
  reference text NOT NULL REFERENCES solution_history.deductions
);

CREATE TABLE IF NOT EXISTS solution_history.facilities (
  facility text PRIMARY KEY,
  revision bigint NOT NULL CHECK (revision > 0),
  body jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS solution_history.bank_links (
  bank_reference text PRIMARY KEY,
  facility text NOT NULL REFERENCES solution_history.facilities,
  notice text NOT NULL,
  returned boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS solution_history.objections (
  tenant text NOT NULL,
  lease text NOT NULL,
  site text NOT NULL,
  year integer NOT NULL,
  revision bigint NOT NULL CHECK (revision > 0),
  body jsonb NOT NULL,
  PRIMARY KEY (tenant, lease, site, year)
);
