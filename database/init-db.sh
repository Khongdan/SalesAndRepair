#!/bin/bash

set -e

SQLCMD="/opt/mssql-tools18/bin/sqlcmd"

echo "========================================"
echo " Waiting for SQL Server..."
echo "========================================"

until $SQLCMD \
    -S sqlserver \
    -U sa \
    -P "$MSSQL_SA_PASSWORD" \
    -C \
    -I \
    -Q "SELECT 1" >/dev/null 2>&1
do
    sleep 2
done

echo "SQL Server is ready."

echo "========================================"
echo " Checking SalesRepairDB..."
echo "========================================"

DB_EXISTS=$(
    $SQLCMD \
        -S sqlserver \
        -U sa \
        -P "$MSSQL_SA_PASSWORD" \
        -C \
        -I \
        -h -1 \
        -W \
        -Q "SET NOCOUNT ON; SELECT CASE WHEN DB_ID('SalesRepairDB') IS NULL THEN 0 ELSE 1 END"
)

DB_EXISTS=$(echo "$DB_EXISTS" | tr -d '[:space:]')

if [ "$DB_EXISTS" = "1" ]; then
    echo "SalesRepairDB already exists."
    echo "Skipping schema.sql and seed.sql."
    echo "========================================"
    echo " Database initialization skipped."
    echo "========================================"
    exit 0
fi

echo "SalesRepairDB does not exist."
echo "Creating database..."

$SQLCMD \
    -S sqlserver \
    -U sa \
    -P "$MSSQL_SA_PASSWORD" \
    -C \
    -I \
    -b \
    -Q "CREATE DATABASE SalesRepairDB"

echo "Database created."

echo "========================================"
echo " Loading schema.sql..."
echo "========================================"

$SQLCMD \
    -S sqlserver \
    -U sa \
    -P "$MSSQL_SA_PASSWORD" \
    -C \
    -I \
    -b \
    -d SalesRepairDB \
    -i /database/schema.sql

echo "Schema loaded successfully."

echo "========================================"
echo " Loading seed.sql (minimal system bootstrap)..."
echo "========================================"

$SQLCMD \
    -S sqlserver \
    -U sa \
    -P "$MSSQL_SA_PASSWORD" \
    -C \
    -I \
    -b \
    -d SalesRepairDB \
    -i /database/seed.sql

echo "Minimal system bootstrap completed (no sample business data)."

echo "========================================"
echo " Database initialization completed."
echo "========================================"
