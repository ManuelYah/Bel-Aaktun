import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../core/services/admin.service';
import { ProductosService } from '../../core/services/productos.service';
import { AuthService } from '../../core/services/auth.service';
import { TalleresService } from '../../core/services/talleres.service';
import { Taller, TallerEditable } from '../../core/models/taller.model';
import {
  ArtesanoAdmin,
  EstadisticasAdmin,
  NuevoArtesano,
  SolicitudAdmin,
  TipoSolicitud,
  EstadoMensaje,
  EstadoResena,
  FiltroMensaje,
  FiltroResena,
  MensajeContacto,
  ResenaAdmin,
  ResumenAdmin
} from '../../core/models/admin.model';
import { Artesania } from '../../core/models/artesania.model';

type Pestana = 'resenas' | 'mensajes' | 'productos' | 'estadisticas' | 'solicitudes' | 'talleres' | 'artesanos';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin.html',
  styleUrl: './admin.css'
})
export class Admin implements OnInit {
  private api = inject(AdminService);
  private productosService = inject(ProductosService);
  private auth = inject(AuthService);
  private talleresService = inject(TalleresService);

  usuario = this.auth.currentUser;

  pestana = signal<Pestana>('resenas');
  filtroResenas = signal<FiltroResena>('PENDIENTE');
  filtroMensajes = signal<FiltroMensaje>('NUEVO');

  resenas = signal<ResenaAdmin[]>([]);
  mensajes = signal<MensajeContacto[]>([]);
  productos = signal<Artesania[]>([]);
  confirmandoId = signal<string | null>(null);
  resumen = signal<ResumenAdmin>({ comentarios_pendientes: 0, mensajes_nuevos: 0 });

  cargando = signal(false);
  error = signal('');
  aviso = signal('');
  trabajandoId = signal<number | null>(null);

  rechazandoId = signal<number | null>(null);
  motivo = signal('');
  fotoAmpliada = signal<string | null>(null);

  // Pestañas nuevas
  estadisticas = signal<EstadisticasAdmin | null>(null);
  solicitudes = signal<SolicitudAdmin[]>([]);
  tipoSolicitud = signal<TipoSolicitud>('reservas');
  tallerSolicitudes = signal<number | null>(null);
  cargandoSolicitudes = signal(false);
  talleres = signal<Taller[]>([]);
  tallerEditando = signal<TallerEditable | null>(null);
  tallerEditandoId = signal<number | null>(null);
  artesanos = signal<ArtesanoAdmin[]>([]);
  nuevoArtesano: NuevoArtesano = { nombre: '', email: '', password: '', taller_id: 0 };
  reseteandoId = signal<number | null>(null);
  passwordReseteo = signal('');
  guardando = signal(false);

  readonly filtrosResenas: { valor: FiltroResena; etiqueta: string }[] = [
    { valor: 'PENDIENTE', etiqueta: 'Pendientes' },
    { valor: 'APROBADO', etiqueta: 'Aprobadas' },
    { valor: 'RECHAZADO', etiqueta: 'Rechazadas' },
    { valor: 'TODOS', etiqueta: 'Todas' }
  ];
  readonly filtrosMensajes: { valor: FiltroMensaje; etiqueta: string }[] = [
    { valor: 'NUEVO', etiqueta: 'Nuevos' },
    { valor: 'LEIDO', etiqueta: 'Leídos' },
    { valor: 'ARCHIVADO', etiqueta: 'Archivados' },
    { valor: 'TODOS', etiqueta: 'Todos' }
  ];

  textoVacioResenas = computed(() => {
    switch (this.filtroResenas()) {
      case 'PENDIENTE':
        return 'No hay reseñas por revisar. Cuando un visitante publique una, aparecerá aquí.';
      case 'APROBADO':
        return 'Todavía no has aprobado reseñas.';
      case 'RECHAZADO':
        return 'No has rechazado ninguna reseña.';
      default:
        return 'Aún no hay reseñas.';
    }
  });

  ngOnInit(): void {
    this.recargarTodo();
  }

  // ---------------------------------------------------------------- carga
  recargarTodo(): void {
    this.cargarResumen();
    this.cargarResenas();
    this.cargarMensajes();
    this.cargarProductos();
  }

  cargarProductos(): void {
    this.productosService.listar().subscribe({
      next: (lista) => this.productos.set(lista),
      error: (e) => this.manejarError(e)
    });
  }

  pedirConfirmacion(clave: string): void {
    this.confirmandoId.set(clave);
  }

  cancelarConfirmacion(): void {
    this.confirmandoId.set(null);
  }

  eliminarProducto(producto: Artesania): void {
    this.trabajandoId.set(producto.id);
    this.productosService.eliminar(producto.id).subscribe({
      next: () => {
        this.trabajandoId.set(null);
        this.confirmandoId.set(null);
        this.mostrarAviso('Producto eliminado del catálogo.');
        this.cargarProductos();
      },
      error: (e) => {
        this.trabajandoId.set(null);
        this.confirmandoId.set(null);
        this.manejarError(e);
      }
    });
  }

  cargarResumen(): void {
    this.api.resumen().subscribe({
      next: (r) => this.resumen.set(r),
      error: (e) => this.manejarError(e)
    });
  }

  cargarResenas(): void {
    this.cargando.set(true);
    this.api.resenas(this.filtroResenas()).subscribe({
      next: (lista) => {
        this.resenas.set(lista);
        this.cargando.set(false);
        this.error.set('');
      },
      error: (e) => {
        this.cargando.set(false);
        this.manejarError(e);
      }
    });
  }

  cargarMensajes(): void {
    this.api.mensajes(this.filtroMensajes()).subscribe({
      next: (lista) => this.mensajes.set(lista),
      error: (e) => this.manejarError(e)
    });
  }

  cambiarFiltroResenas(valor: FiltroResena): void {
    this.filtroResenas.set(valor);
    this.rechazandoId.set(null);
    this.cargarResenas();
  }

  cambiarFiltroMensajes(valor: FiltroMensaje): void {
    this.filtroMensajes.set(valor);
    this.cargarMensajes();
  }

  // ---------------------------------------------------------------- reseñas
  aprobar(resena: ResenaAdmin): void {
    this.moderar(resena, 'APROBADO', 'Reseña aprobada: ya aparece en el foro.');
  }

  abrirRechazo(resena: ResenaAdmin): void {
    this.motivo.set('');
    this.rechazandoId.set(resena.id);
  }

  cancelarRechazo(): void {
    this.rechazandoId.set(null);
  }

  escribirMotivo(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
  }

  confirmarRechazo(resena: ResenaAdmin): void {
    this.moderar(resena, 'RECHAZADO', 'Reseña rechazada: no se mostrará en el foro.', this.motivo());
  }

  regresarAPendiente(resena: ResenaAdmin): void {
    this.moderar(resena, 'PENDIENTE', 'La reseña volvió a pendientes.');
  }

  private moderar(resena: ResenaAdmin, estado: EstadoResena, mensaje: string, motivo = ''): void {
    this.trabajandoId.set(resena.id);
    this.api.moderarResena(resena.id, estado, motivo).subscribe({
      next: () => {
        this.trabajandoId.set(null);
        this.rechazandoId.set(null);
        this.mostrarAviso(mensaje);
        this.cargarResenas();
        this.cargarResumen();
      },
      error: (e) => {
        this.trabajandoId.set(null);
        this.manejarError(e);
      }
    });
  }

  eliminarResena(resena: ResenaAdmin): void {
    this.trabajandoId.set(resena.id);
    this.api.eliminarResena(resena.id).subscribe({
      next: () => {
        this.trabajandoId.set(null);
        this.confirmandoId.set(null);
        this.mostrarAviso('Reseña eliminada.');
        this.cargarResenas();
        this.cargarResumen();
      },
      error: (e) => {
        this.trabajandoId.set(null);
        this.manejarError(e);
      }
    });
  }

  estrellas(valor: number): string {
    const n = Math.max(0, Math.min(5, Math.round(valor)));
    return '★'.repeat(n) + '☆'.repeat(5 - n);
  }

  etiquetaEstado(estado: EstadoResena): string {
    return { PENDIENTE: 'Pendiente', APROBADO: 'Aprobada', RECHAZADO: 'Rechazada' }[estado];
  }

  ampliarFoto(url: string): void {
    this.fotoAmpliada.set(url);
  }

  cerrarFoto(): void {
    this.fotoAmpliada.set(null);
  }

  // ---------------------------------------------------------------- mensajes
  marcarMensaje(mensaje: MensajeContacto, estado: EstadoMensaje, aviso: string): void {
    this.trabajandoId.set(mensaje.id);
    this.api.actualizarMensaje(mensaje.id, estado).subscribe({
      next: () => {
        this.trabajandoId.set(null);
        this.mostrarAviso(aviso);
        this.cargarMensajes();
        this.cargarResumen();
      },
      error: (e) => {
        this.trabajandoId.set(null);
        this.manejarError(e);
      }
    });
  }

  eliminarMensaje(mensaje: MensajeContacto): void {
    this.trabajandoId.set(mensaje.id);
    this.api.eliminarMensaje(mensaje.id).subscribe({
      next: () => {
        this.trabajandoId.set(null);
        this.confirmandoId.set(null);
        this.mostrarAviso('Mensaje eliminado.');
        this.cargarMensajes();
        this.cargarResumen();
      },
      error: (e) => {
        this.trabajandoId.set(null);
        this.manejarError(e);
      }
    });
  }

  enlaceCorreo(mensaje: MensajeContacto): string {
    const asunto = encodeURIComponent('Respuesta a tu mensaje en Bel-Aaktun');
    return `mailto:${mensaje.email}?subject=${asunto}`;
  }

  enlaceWhatsApp(mensaje: MensajeContacto): string {
    const digitos = (mensaje.telefono || '').replace(/\D/g, '');
    // Teléfonos de 10 dígitos son de México: se agrega la lada del país.
    const numero = digitos.length === 10 ? `52${digitos}` : digitos;
    return `https://wa.me/${numero}`;
  }

  // ---------------------------------------------------------------- pestañas nuevas
  irA(destino: Pestana): void {
    this.pestana.set(destino);
    this.error.set('');
    if (destino === 'estadisticas') {
      this.cargarEstadisticas();
    } else if (destino === 'solicitudes') {
      this.cargarTalleres();
      this.cargarSolicitudes();
    } else if (destino === 'talleres') {
      this.cargarTalleres(true);
    } else if (destino === 'artesanos') {
      this.cargarTalleres();
      this.cargarArtesanos();
    }
  }

  // ---- Estadísticas
  cargarEstadisticas(): void {
    this.api.estadisticas().subscribe({
      next: (e) => this.estadisticas.set(e),
      error: (e) => this.manejarError(e)
    });
  }

  porcentajeRanking(valor: number): number {
    const maximo = Math.max(1, ...(this.estadisticas()?.talleres_mas_reservados.map((t) => t.reservas) ?? [1]));
    return Math.round((valor / maximo) * 100);
  }

  // ---- Reservas y apartados
  cargarSolicitudes(): void {
    this.cargandoSolicitudes.set(true);
    this.api.solicitudes(this.tipoSolicitud(), this.tallerSolicitudes()).subscribe({
      next: (lista) => {
        this.solicitudes.set(lista);
        this.cargandoSolicitudes.set(false);
      },
      error: (e) => {
        this.cargandoSolicitudes.set(false);
        this.manejarError(e);
      }
    });
  }

  cambiarTipoSolicitud(tipo: TipoSolicitud): void {
    this.tipoSolicitud.set(tipo);
    this.cargarSolicitudes();
  }

  cambiarTallerSolicitudes(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.tallerSolicitudes.set(valor ? Number(valor) : null);
    this.cargarSolicitudes();
  }

  claseEstado(estado: string | null): string {
    const e = (estado || 'pendiente').toLowerCase();
    if (e.startsWith('confirm')) return 'aprobado';
    if (e.startsWith('cancel') || e.startsWith('rechaz')) return 'rechazado';
    return 'pendiente';
  }

  // ---- Talleres
  cargarTalleres(recargar = false): void {
    if (this.talleres().length && !recargar) return;
    this.talleresService.listar(recargar).subscribe({
      next: (lista) => this.talleres.set(lista),
      error: (e) => this.manejarError(e)
    });
  }

  nuevoTaller(): void {
    this.tallerEditandoId.set(null);
    this.tallerEditando.set({ nombre_taller: '' });
  }

  editarTaller(taller: Taller): void {
    const { id, ...editable } = taller;
    this.tallerEditandoId.set(id);
    this.tallerEditando.set({ ...editable });
  }

  guardarTaller(): void {
    const datos = this.tallerEditando();
    if (!datos) return;
    const id = this.tallerEditandoId();
    this.guardando.set(true);
    const peticion = id ? this.talleresService.actualizar(id, datos) : this.talleresService.crear(datos);
    peticion.subscribe({
      next: () => {
        this.guardando.set(false);
        this.tallerEditando.set(null);
        this.mostrarAviso(id ? 'Taller actualizado.' : 'Taller registrado.');
        this.cargarTalleres(true);
      },
      error: (e) => {
        this.guardando.set(false);
        this.manejarError(e);
      }
    });
  }

  // ---- Artesanos
  cargarArtesanos(): void {
    this.api.artesanos().subscribe({
      next: (lista) => this.artesanos.set(lista),
      error: (e) => this.manejarError(e)
    });
  }

  crearArtesano(): void {
    this.guardando.set(true);
    this.api.crearArtesano({ ...this.nuevoArtesano }).subscribe({
      next: () => {
        this.guardando.set(false);
        this.mostrarAviso(`Cuenta creada para ${this.nuevoArtesano.email}.`);
        this.nuevoArtesano = { nombre: '', email: '', password: '', taller_id: 0 };
        this.cargarArtesanos();
      },
      error: (e) => {
        this.guardando.set(false);
        this.manejarError(e);
      }
    });
  }

  cambiarPasswordArtesano(id: number): void {
    this.guardando.set(true);
    this.api.cambiarPasswordArtesano(id, this.passwordReseteo()).subscribe({
      next: () => {
        this.guardando.set(false);
        this.reseteandoId.set(null);
        this.mostrarAviso('Contraseña actualizada. Compártela con el artesano.');
      },
      error: (e) => {
        this.guardando.set(false);
        this.manejarError(e);
      }
    });
  }

  // ---------------------------------------------------------------- general
  fecha(valor: string | null | undefined): string {
    if (!valor) {
      return '';
    }
    const fecha = new Date(valor);
    return isNaN(fecha.getTime())
      ? ''
      : fecha.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
  }

  cerrarSesion(): void {
    this.auth.logout();
  }

  private mostrarAviso(texto: string): void {
    this.aviso.set(texto);
    setTimeout(() => this.aviso.set(''), 4000);
  }

  private manejarError(e: HttpErrorResponse): void {
    // El interceptor ya cierra la sesión si el servidor responde 401.
    if (e.status === 401) {
      return;
    }
    this.error.set(
      e.status === 0
        ? 'No se pudo conectar con el servidor. Revisa que el backend esté en marcha.'
        : e.error?.error || 'Ocurrió un error inesperado. Inténtalo de nuevo.'
    );
  }
}
