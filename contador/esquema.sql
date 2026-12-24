-- Un renglón por día, relato y tipo de evento. No se guarda nada sobre quién lee.
CREATE TABLE IF NOT EXISTS eventos (
  fecha  TEXT NOT NULL,     -- AAAA-MM-DD (UTC)
  relato TEXT NOT NULL,     -- id del relato, p. ej. "plata"
  tipo   TEXT NOT NULL,     -- "abierto" o "completo"
  cuenta INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (fecha, relato, tipo)
);

-- Desglose de las aperturas: tipo de dispositivo, sistema, país y procedencia. Solo totales por día.
CREATE TABLE IF NOT EXISTS desglose (
  fecha     TEXT NOT NULL,
  relato    TEXT NOT NULL,
  dimension TEXT NOT NULL,  -- "dispositivo", "sistema", "pais" u "origen"
  valor     TEXT NOT NULL,  -- p. ej. "celular", "Android", "PE", "WhatsApp"
  cuenta    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (fecha, relato, dimension, valor)
);
