# adapters

Owns I/O: the database, files, external APIs, the clock, environment variables. One adapter per outside system;
each returns contract shapes so the rest of the app never sees a vendor's types.
Imports: contracts, core.
