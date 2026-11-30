import os

# Las pruebas no deben leer becal-backend/.env (credenciales reales: enviarían correos).
os.environ["BECAL_IGNORAR_ENV"] = "1"
