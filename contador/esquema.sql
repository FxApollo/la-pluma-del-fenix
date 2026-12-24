-- Un renglón por día, relato y tipo de evento. No se guarda nada sobre quién lee.
CREATE TABLE IF NOT EXISTS eventos (
  fecha  TEXT NOT NULL,     -- AAAA-MM-DD (UTC)
  relato TEXT NOT NULL,     -- id del relato, p. ej. "plata"
  tipo   TEXT NOT NULL,     -- "abierto" o "completo"
  cuenta INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (fecha, relato, tipo)
);
