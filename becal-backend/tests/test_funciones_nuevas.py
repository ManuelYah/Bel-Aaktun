"""Pruebas de: talleres, validación de reservas/apartados, anti-spam, avisos por
correo, cancelación por el visitante, cuentas (contraseña y recuperación),
panel de administración e imágenes de productos como archivos.

    cd becal-backend && python -m unittest discover -s tests -t . -v
"""
import base64
import json
import os
from datetime import date, timedelta
from unittest import mock

from tests.test_api import PNG, PruebaBase

from app.extensions import mail
from app.security import crear_token_recuperacion, limite_recuperacion, limite_solicitudes


def manana(dias=1):
    return (date.today() + timedelta(days=dias)).isoformat()


class BaseNuevas(PruebaBase):
    def setUp(self):
        super().setUp()
        limite_solicitudes.vaciar()
        limite_recuperacion.vaciar()
        self.app.config["SOLICITUDES_MAX_POR_HORA"] = 50
        self.app.config["RESERVA_CUPO_POR_HORARIO"] = 15
        self.db.sq.execute(
            "UPDATE artesanias SET horario = '9:00 AM - 7:00 PM', lat = 20.43, lng = -90.02 WHERE id = 1"
        )
        self.db.sq.commit()

    def reserva(self, **cambios):
        datos = {
            "taller_id": 1, "nombre_visitante": "Eva Díaz", "email_visitante": "eva@correo.com",
            "telefono_visitante": "9961234567", "numero_personas": 2,
            "fecha_reserva": manana(), "hora_reserva": "11:00",
        }
        datos.update(cambios)
        return self.cliente.post("/api/reservas", json=datos)

    def producto(self, taller_id=2):
        cur = self.db.sq.execute(
            "INSERT INTO productos (artesano_id, nombre_pieza, precio, calidad, imagenes) VALUES (?, 'Sombrero', 100, 'Fina', '[]')",
            (taller_id,),
        )
        self.db.sq.commit()
        return cur.lastrowid


class PruebasDeTalleres(BaseNuevas):
    def test_lista_publica_con_ubicacion_y_horario(self):
        talleres = self.cliente.get("/api/talleres").get_json()
        uno = next(t for t in talleres if t["id"] == 1)
        self.assertEqual(uno["horario"], "9:00 AM - 7:00 PM")
        self.assertAlmostEqual(uno["lat"], 20.43)

    def test_solo_su_artesano_o_el_admin_lo_editan(self):
        uno = self.cabeceras("uno@belaaktun.com", "clave-uno-123")
        self.assertEqual(self.cliente.put("/api/talleres/1", json={"horario": "8 a 6"}).status_code, 401)
        self.assertEqual(self.cliente.put("/api/talleres/2", json={"horario": "8 a 6"}, headers=uno).status_code, 403)
        r = self.cliente.put("/api/talleres/1", json={"horario": "8:00 AM - 6:00 PM"}, headers=uno)
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(r.get_json()["horario"], "8:00 AM - 6:00 PM")
        self.assertEqual(self.cliente.put("/api/talleres/1", json={"lat": 200}, headers=uno).status_code, 400)
        self.assertEqual(self.cliente.put("/api/talleres/2", json={"horario": "x"}, headers=self.admin()).status_code, 200)

    def test_solo_el_admin_crea_talleres(self):
        nuevo = {"nombre_taller": "Taller Tres", "telefono_whatsapp": "529961112233"}
        uno = self.cabeceras("uno@belaaktun.com", "clave-uno-123")
        self.assertEqual(self.cliente.post("/api/talleres", json=nuevo, headers=uno).status_code, 403)
        r = self.cliente.post("/api/talleres", json=nuevo, headers=self.admin())
        self.assertEqual(r.status_code, 201, r.get_json())
        self.assertEqual(self.cliente.post("/api/talleres", json={}, headers=self.admin()).status_code, 400)


class PruebasDeReservas(BaseNuevas):
    def test_reserva_valida_avisa_al_artesano(self):
        with mail.record_messages() as enviados:
            r = self.reserva()
        self.assertEqual(r.status_code, 201, r.get_json())
        destinatarios = [m.recipients for m in enviados]
        self.assertIn(["uno@belaaktun.com"], destinatarios)       # aviso al artesano
        self.assertIn(["eva@correo.com"], destinatarios)          # confirmación al visitante

    def test_rechaza_fechas_pasadas_horas_fuera_de_horario_y_personas_de_mas(self):
        self.assertEqual(self.reserva(fecha_reserva=manana(-1)).status_code, 400)
        self.assertEqual(self.reserva(hora_reserva="23:00").status_code, 400)
        self.assertEqual(self.reserva(numero_personas=40).status_code, 400)
        self.assertEqual(self.reserva(email_visitante="no-es-correo").status_code, 400)
        self.assertEqual(self.reserva(taller_id=999).status_code, 400)

    def test_no_permite_duplicados_ni_pasar_el_cupo(self):
        self.assertEqual(self.reserva().status_code, 201)
        self.assertEqual(self.reserva().status_code, 409)  # mismo correo, día y hora
        self.app.config["RESERVA_CUPO_POR_HORARIO"] = 5
        r = self.reserva(email_visitante="otro@correo.com", numero_personas=4)
        self.assertEqual(r.status_code, 409)
        self.assertIn("quedan 3", r.get_json()["error"])
        self.assertEqual(self.reserva(email_visitante="otro@correo.com", numero_personas=3).status_code, 201)

    def test_campo_trampa_y_limite_por_ip(self):
        r = self.reserva(website="spam.com")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(self.db.sql("SELECT COUNT(*) AS n FROM reservas")[0]["n"], 0)

        self.app.config["SOLICITUDES_MAX_POR_HORA"] = 2
        self.assertEqual(self.reserva(hora_reserva="10:00").status_code, 201)
        self.assertEqual(self.reserva(hora_reserva="12:00").status_code, 201)
        self.assertEqual(self.reserva(hora_reserva="13:00").status_code, 429)

    def test_al_confirmar_se_avisa_al_visitante(self):
        rid = self.reserva().get_json()["folio"].split("-")[1]
        uno = self.cabeceras("uno@belaaktun.com", "clave-uno-123")
        with mail.record_messages() as enviados:
            r = self.cliente.patch(f"/api/reservas/{int(rid)}", json={"estado": "Confirmada", "respuesta_artesano": "¡Te esperamos!"}, headers=uno)
        self.assertEqual(r.status_code, 200)
        self.assertEqual([m.recipients for m in enviados], [["eva@correo.com"]])
        self.assertIn("¡Te esperamos!", enviados[0].html)


class PruebasDeApartados(BaseNuevas):
    def test_el_taller_sale_del_producto_y_se_avisa_al_artesano(self):
        pid = self.producto(taller_id=2)
        with mail.record_messages() as enviados:
            r = self.cliente.post("/api/apartados", json={
                "producto_id": pid, "taller_id": 1,  # taller_id falso: se ignora
                "nombre_cliente": "Luis", "telefono_cliente": "9961234567", "cantidad": 2,
            })
        self.assertEqual(r.status_code, 201, r.get_json())
        self.assertEqual(self.db.sql("SELECT taller_id FROM apartados")[0]["taller_id"], 2)
        self.assertIn(["dos@belaaktun.com"], [m.recipients for m in enviados])

    def test_validaciones(self):
        pid = self.producto()
        base = {"producto_id": pid, "nombre_cliente": "Luis", "telefono_cliente": "9961234567"}
        self.assertEqual(self.cliente.post("/api/apartados", json=dict(base, producto_id=999)).status_code, 404)
        self.assertEqual(self.cliente.post("/api/apartados", json=dict(base, cantidad=0)).status_code, 400)
        self.assertEqual(self.cliente.post("/api/apartados", json=dict(base, telefono_cliente="12")).status_code, 400)


class PruebasDeCancelacion(BaseNuevas):
    def test_el_visitante_cancela_con_su_contacto(self):
        folio = self.reserva().get_json()["folio"]
        self.assertEqual(self.cliente.post("/api/seguimiento/cancelar", json={"folio": folio, "contacto": "otro@correo.com"}).status_code, 404)
        with mail.record_messages() as enviados:
            r = self.cliente.post("/api/seguimiento/cancelar", json={"folio": folio, "contacto": "996 123 4567"})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(self.db.sql("SELECT estado FROM reservas")[0]["estado"], "Cancelada")
        self.assertIn(["uno@belaaktun.com"], [m.recipients for m in enviados])
        # Una vez cancelada ya no se puede volver a cancelar.
        self.assertEqual(self.cliente.post("/api/seguimiento/cancelar", json={"folio": folio, "contacto": "eva@correo.com"}).status_code, 400)


class PruebasDeCuenta(BaseNuevas):
    def test_cambiar_password(self):
        uno = self.cabeceras("uno@belaaktun.com", "clave-uno-123")
        url = "/api/auth/password"
        self.assertEqual(self.cliente.post(url, json={"actual": "mala", "nueva": "nueva-clave-1"}, headers=uno).status_code, 400)
        self.assertEqual(self.cliente.post(url, json={"actual": "clave-uno-123", "nueva": "corta"}, headers=uno).status_code, 400)
        self.assertEqual(self.cliente.post(url, json={"actual": "clave-uno-123", "nueva": "nueva-clave-1"}, headers=uno).status_code, 200)
        self.assertEqual(self.login("uno@belaaktun.com", "nueva-clave-1").status_code, 200)

    def test_recuperar_password_con_enlace_de_un_solo_uso(self):
        with mail.record_messages() as enviados:
            r = self.cliente.post("/api/auth/recuperar", json={"email": "uno@belaaktun.com"})
            r_falso = self.cliente.post("/api/auth/recuperar", json={"email": "nadie@belaaktun.com"})
        self.assertEqual(r.get_json(), r_falso.get_json())  # no revela si el correo existe
        self.assertEqual(len(enviados), 1)
        self.assertIn("/restablecer?token=", enviados[0].html)

        with self.app.test_request_context():
            usuario = self.db.sql("SELECT id, password_hash FROM usuarios WHERE email = 'uno@belaaktun.com'")[0]
            token = crear_token_recuperacion(usuario)
        r = self.cliente.post("/api/auth/restablecer", json={"token": token, "password": "otra-clave-9"})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(self.login("uno@belaaktun.com", "otra-clave-9").status_code, 200)
        # El mismo enlace ya no sirve.
        self.assertEqual(self.cliente.post("/api/auth/restablecer", json={"token": token, "password": "otra-clave-10"}).status_code, 400)
        self.assertEqual(self.cliente.post("/api/auth/restablecer", json={"token": "basura", "password": "otra-clave-10"}).status_code, 400)


class PruebasDelPanelAdmin(BaseNuevas):
    def test_crear_artesano_y_cambiarle_la_password(self):
        uno = self.cabeceras("uno@belaaktun.com", "clave-uno-123")
        nuevo = {"nombre": "Doña Rosa", "email": "rosa@belaaktun.com", "password": "rosa-clave-1", "taller_id": 2}
        self.assertEqual(self.cliente.post("/api/admin/artesanos", json=nuevo, headers=uno).status_code, 403)
        r = self.cliente.post("/api/admin/artesanos", json=nuevo, headers=self.admin())
        self.assertEqual(r.status_code, 201, r.get_json())
        self.assertEqual(self.cliente.post("/api/admin/artesanos", json=nuevo, headers=self.admin()).status_code, 409)
        self.assertEqual(self.login("rosa@belaaktun.com", "rosa-clave-1").status_code, 200)

        rid = r.get_json()["id"]
        url = f"/api/admin/artesanos/{rid}/password"
        self.assertEqual(self.cliente.post(url, json={"password": "rosa-nueva-2"}, headers=self.admin()).status_code, 200)
        self.assertEqual(self.login("rosa@belaaktun.com", "rosa-nueva-2").status_code, 200)
        nombres = [a["email"] for a in self.cliente.get("/api/admin/artesanos", headers=self.admin()).get_json()]
        self.assertIn("rosa@belaaktun.com", nombres)
        self.assertNotIn("admin@belaaktun.com", nombres)

    def test_solicitudes_y_estadisticas(self):
        self.reserva()
        self.cliente.post("/api/apartados", json={"producto_id": self.producto(), "nombre_cliente": "Luis", "telefono_cliente": "9961234567"})
        reservas = self.cliente.get("/api/admin/solicitudes?tipo=reservas", headers=self.admin()).get_json()
        apartados = self.cliente.get("/api/admin/solicitudes?tipo=apartados", headers=self.admin()).get_json()
        self.assertEqual(len(reservas), 1)
        self.assertEqual(apartados[0]["nombre_pieza"], "Sombrero")
        stats = self.cliente.get("/api/admin/estadisticas", headers=self.admin()).get_json()
        self.assertEqual(stats["reservas"]["total"], 1)
        self.assertEqual(stats["apartados"]["por_estado"], {"pendiente": 1})
        self.assertEqual(stats["talleres"], 2)


class PruebasDeImagenesDeProductos(BaseNuevas):
    def test_las_imagenes_se_guardan_como_archivo_y_se_borran(self):
        carpeta = os.path.join(self.carpeta, "productos")
        with mock.patch("app.utils.carpeta_productos", lambda root_path=None: carpeta):
            uno = self.cabeceras("uno@belaaktun.com", "clave-uno-123")
            data_url = "data:image/png;base64," + base64.b64encode(PNG).decode()
            r = self.cliente.post("/api/productos", json={
                "taller_id": 1, "nombre_pieza": "Bolsa", "precio": 50, "imagenes": [data_url],
            }, headers=uno)
            self.assertEqual(r.status_code, 201, r.get_json())
            guardadas = json.loads(self.db.sql("SELECT imagenes FROM productos")[0]["imagenes"])
            self.assertTrue(guardadas[0].startswith("/static/uploads/productos/"))
            self.assertEqual(len(os.listdir(carpeta)), 1)

            publico = self.cliente.get("/api/productos/taller/1").get_json()[0]
            self.assertTrue(publico["imagen_url"].startswith("http"))

            pid = self.db.sql("SELECT id FROM productos")[0]["id"]
            # Al editar sin esa foto, el archivo se borra.
            r = self.cliente.put(f"/api/productos/{pid}", json={"nombre_pieza": "Bolsa", "imagenes": []}, headers=uno)
            self.assertEqual(r.status_code, 200)
            self.assertEqual(os.listdir(carpeta), [])

            falsa = "data:image/png;base64," + base64.b64encode(b"no soy una imagen").decode()
            r = self.cliente.post("/api/productos", json={"taller_id": 1, "nombre_pieza": "X", "imagenes": [falsa]}, headers=uno)
            self.assertEqual(r.status_code, 400)
