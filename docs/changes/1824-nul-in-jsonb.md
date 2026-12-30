# 1824. A NUL escape in JSON is bad input

PostgreSQL refuses `\u0000` in a value cast to jsonb with SQLSTATE 22P05. The shared error handler answered 500 and logged an error. It now answers the same 400 as for 22021, without an error line. The Level test sends such a value to a real jsonb column.
