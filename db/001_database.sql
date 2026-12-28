-- Local setup only. Skip this file for an existing Neon database.
-- Create the application database once while connected to postgres.
-- Run outside a transaction, then reconnect to fridge_management.
CREATE DATABASE fridge_management;
