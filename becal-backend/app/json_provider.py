"""Serialización JSON de la API.

Flask, por defecto, convierte:
  - Decimal  -> texto ("120.00"), así que los precios llegaban al frontend como string.
  - date/datetime -> fecha HTTP ("Sat, 05 Dec 2026 00:00:00 GMT"), marcada como GMT
    aunque MySQL guarda la hora local; el navegador la desplazaba de zona horaria.

Aquí se envían los precios como número y las fechas en ISO 8601 sin zona
("2026-12-05" y "2026-11-30T09:15:00"), que el frontend interpreta como hora local.
"""
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from flask.json.provider import DefaultJSONProvider


class ApiJSONProvider(DefaultJSONProvider):
    @staticmethod
    def default(o):
        if isinstance(o, Decimal):
            return float(o)
        if isinstance(o, (datetime, date, time)):
            return o.isoformat()
        if isinstance(o, timedelta):
            # PyMySQL entrega las columnas TIME como timedelta.
            total = int(o.total_seconds())
            return f"{total // 3600:02d}:{total % 3600 // 60:02d}"
        return DefaultJSONProvider.default(o)
