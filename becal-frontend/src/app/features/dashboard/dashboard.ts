import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ReservasService } from '../../core/services/reservas.service';
import { ApartadosService } from '../../core/services/apartados.service';
import { ProductosService } from '../../core/services/productos.service';
import { Reserva } from '../../core/models/reserva.model';
import { Apartado } from '../../core/models/apartado.model';
import { GuardarProductoPayload, Producto } from '../../core/models/producto.model';
import { CambioEstadoSolicitud } from '../../core/models/solicitud.model';
import { TalleresService } from '../../core/services/talleres.service';
import { TallerEditable } from '../../core/models/taller.model';

type SeccionDashboard = 'productos' | 'apartados' | 'reservas' | 'taller' | 'cuenta';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css']
})
export class Dashboard implements OnInit {
  tallerId: number = 0;
  nombreTallerSesion: string = '';

  // Navegación reactiva entre las tres secciones del dashboard
  seccionActiva: SeccionDashboard = 'productos';

  // Mi taller
  tallerForm: TallerEditable | null = null;
  cargandoTaller = false;
  guardandoTaller = false;
  mensajeTaller = '';
  errorTaller = false;

  // Mi cuenta
  passwordActual = '';
  passwordNueva = '';
  passwordConfirmacion = '';
  guardandoPassword = false;
  mensajePassword = '';
  errorPassword = false;

  // Control del sidebar en dispositivos móviles
  menuAbierto: boolean = false;

  // Contador de solicitudes de apartado pendientes
  get apartadosPendientes(): number {
    return this.apartados.filter(ap =>
      (ap.estado || '').toLowerCase() === 'pendiente'
    ).length;
  }

  // Contador de reservas pendientes
  get reservasPendientes(): number {
    return this.reservas.filter(res =>
      (res.estado || '').toLowerCase() === 'pendiente'
    ).length;
  }

  // Cambia la sección visible sin recargar la página
  cambiarSeccion(
    seccion: SeccionDashboard
  ): void {
    this.seccionActiva = seccion;
    this.menuAbierto = false;
    if (seccion === 'taller' && !this.tallerForm) {
      this.cargarTaller();
    }
    this.mensajePassword = '';
  }

  // Abre o cierra el menú lateral móvil
  alternarMenu(): void {
    this.menuAbierto = !this.menuAbierto;
  }

  // Cierra el menú lateral
  cerrarMenu(): void {
    this.menuAbierto = false;
  }
  
  reservas: Reserva[] = [];
  apartados: Apartado[] = [];
  productos: Producto[] = [];

  modoEdicion: boolean = false;
  productoEditandoId: number | null = null;

  // Modal para responder apartado
  apartadoSeleccionado: Apartado | null = null;
  mostrarModalRespuesta: boolean = false;
  accionModal: 'Confirmar' | 'Cancelar' = 'Confirmar';
  mensajeArtesano: string = '';
  medioContacto: 'whatsapp' | 'email' = 'whatsapp';

  // Modal para responder reserva
  reservaSeleccionada: Reserva | null = null;
  mostrarModalReserva: boolean = false;
  accionReservaModal: 'Confirmar' | 'Cancelar' = 'Confirmar';
  mensajeReservaArtesano: string = '';
  medioContactoReserva: 'whatsapp' | 'email' = 'whatsapp';

  nuevoProducto: Producto = {
    nombre_pieza: '',
    descripcion: '',
    precio: 0,
    calidad: 'Fina',
    imagen_url: '',
    imagenes: ['']
  };

  constructor(
    private reservasService: ReservasService,
    private apartadosService: ApartadosService,
    private productosService: ProductosService,
    private talleresService: TalleresService,
    private cdr: ChangeDetectorRef,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    const usuarioSesion = localStorage.getItem('usuario');
    if (usuarioSesion) {
      try {
        const usuario = JSON.parse(usuarioSesion);
        if (usuario && usuario.taller_id) {
          this.tallerId = Number(usuario.taller_id);
          this.nombreTallerSesion = usuario.nombre_taller || usuario.nombre || 'Taller Artesanal';
        }
      } catch (e) {
        console.error('Error al leer datos de la sesión:', e);
      }
    }

    if (this.tallerId) {
      this.cargarReservas();
      this.cargarApartados();
      this.cargarProductos();
      this.cargarTaller();
    }
  }

  cargarReservas(): void {
    this.reservasService.listarPorTaller(this.tallerId).subscribe({
      next: (data) => {
        this.reservas = [...data];
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error cargando reservas:', err)
    });
  }

  cargarApartados(): void {
    this.apartadosService.listarPorTaller(this.tallerId).subscribe({
      next: (data) => {
        this.apartados = [...data];
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error cargando apartados:', err)
    });
  }

  cargarProductos(): void {
    this.productosService.listarPorTaller(this.tallerId).subscribe({
      next: (data) => {
        this.productos = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error cargando productos:', err)
    });
  }

  // --- LÓGICA DE GESTIÓN DE APARTADOS ---

  abrirModalRespuesta(apartado: Apartado, accion: 'Confirmar' | 'Cancelar'): void {
    this.apartadoSeleccionado = apartado;
    this.accionModal = accion;
    this.mostrarModalRespuesta = true;

    if (accion === 'Confirmar') {
      this.mensajeArtesano = `¡Hola ${apartado.nombre_cliente}! Te confirmo que recibimos tu pedido de (${apartado.cantidad}) pieza(s) de "${apartado.nombre_pieza || 'Artesanía'}". Estará listo para recoger en el taller. El pago se realiza directamente al recoger en efectivo o transferencia.`;
    } else {
      this.mensajeArtesano = `Hola ${apartado.nombre_cliente}, respecto a tu apartado de "${apartado.nombre_pieza || 'Artesanía'}", lamentablemente no tenemos stock disponible en este momento. Te notificaremos cuando tengamos más piezas.`;
    }
    this.cdr.detectChanges();
  }

  cerrarModalRespuesta(): void {
    this.mostrarModalRespuesta = false;
    this.apartadoSeleccionado = null;
    this.mensajeArtesano = '';
  }

  enviarRespuestaYActualizar(): void {
    if (!this.apartadoSeleccionado) return;

    const nuevoEstado = this.accionModal === 'Confirmar' ? 'Confirmado' : 'Cancelado';
    const payload: CambioEstadoSolicitud = {
      estado: nuevoEstado,
      respuesta_artesano: this.mensajeArtesano
    };

    this.apartadosService.actualizarEstado(this.apartadoSeleccionado.id, payload).subscribe({
      next: () => {
        if (this.medioContacto === 'whatsapp' && this.apartadoSeleccionado?.telefono_cliente) {
          const mensajeEncoded = encodeURIComponent(this.mensajeArtesano);
          const url = `https://wa.me/${this.apartadoSeleccionado.telefono_cliente}?text=${mensajeEncoded}`;
          window.open(url, '_blank');
        } else if (this.medioContacto === 'email' && this.apartadoSeleccionado?.email_cliente) {
          const asunto = encodeURIComponent(`Estado de tu apartado - ${this.nombreTallerSesion}`);
          const cuerpo = encodeURIComponent(this.mensajeArtesano);
          const mailtoUrl = `mailto:${this.apartadoSeleccionado.email_cliente}?subject=${asunto}&body=${cuerpo}`;
          window.location.href = mailtoUrl;
        }

        alert('Apartado marcado como ' + nuevoEstado + ' y mensaje preparado.');
        this.cerrarModalRespuesta();
        this.cargarApartados();
      },
      error: (err) => console.error('Error al actualizar apartado:', err)
    });
  }

  eliminarApartado(apartadoId: number): void {
    if (confirm('¿Estás seguro de eliminar este registro de apartado?')) {
      this.apartadosService.eliminar(apartadoId).subscribe({
        next: () => this.cargarApartados(),
        error: (err) => console.error('Error eliminando apartado:', err)
      });
    }
  }

  // --- LÓGICA DE GESTIÓN DE RESERVAS ---

  abrirModalReserva(reserva: Reserva, accion: 'Confirmar' | 'Cancelar'): void {
    this.reservaSeleccionada = reserva;
    this.accionReservaModal = accion;
    this.mostrarModalReserva = true;

    const fechaFormateada = reserva.fecha_reserva || 'la fecha indicada';
    const horaFormateada = reserva.hora_reserva || '';

    if (accion === 'Confirmar') {
      this.mensajeReservaArtesano = `¡Hola ${reserva.nombre_visitante}! Te confirmo que tu visita al taller "${this.nombreTallerSesion}" para el día ${fechaFormateada} a las ${horaFormateada} hrs (${reserva.numero_personas} persona(s)) ha sido ACEPTADA. ¡Te esperamos!`;
    } else {
      this.mensajeReservaArtesano = `Hola ${reserva.nombre_visitante}, respecto a tu solicitud de visita al taller "${this.nombreTallerSesion}" para el día ${fechaFormateada}, lamentablemente no nos será posible recibirles en ese horario.`;
    }
    this.cdr.detectChanges();
  }

  cerrarModalReserva(): void {
    this.mostrarModalReserva = false;
    this.reservaSeleccionada = null;
    this.mensajeReservaArtesano = '';
  }

  enviarRespuestaReservaYActualizar(): void {
    if (!this.reservaSeleccionada) return;

    const reservaId = this.reservaSeleccionada.id;
    if (!reservaId) return;

    const nuevoEstado = this.accionReservaModal === 'Confirmar' ? 'Confirmada' : 'Cancelada';
    const payload: CambioEstadoSolicitud = {
      estado: nuevoEstado,
      respuesta_artesano: this.mensajeReservaArtesano // <-- ¡Faltaba esta línea en el payload!
    };

    this.reservasService.actualizarEstado(reservaId, payload).subscribe({
      next: () => {
        if (this.medioContactoReserva === 'whatsapp' && this.reservaSeleccionada?.telefono_visitante) {
          const mensajeEncoded = encodeURIComponent(this.mensajeReservaArtesano);
          const url = `https://wa.me/${this.reservaSeleccionada.telefono_visitante}?text=${mensajeEncoded}`;
          window.open(url, '_blank');
        } else if (this.medioContactoReserva === 'email' && this.reservaSeleccionada?.email_visitante) {
          const asunto = encodeURIComponent(`Estado de tu reserva de visita - ${this.nombreTallerSesion}`);
          const cuerpo = encodeURIComponent(this.mensajeReservaArtesano);
          const mailtoUrl = `mailto:${this.reservaSeleccionada.email_visitante}?subject=${asunto}&body=${cuerpo}`;
          window.location.href = mailtoUrl;
        }

        alert('Reserva marcada como ' + nuevoEstado + ' y mensaje preparado.');
        this.cerrarModalReserva();
        this.cargarReservas();
      },
      error: (err) => console.error('Error al actualizar estado de reserva:', err)
    });
  }

  eliminarReserva(reservaId?: number): void {
    if (!reservaId) return;
    if (confirm('¿Estás seguro de eliminar esta reserva?')) {
      this.reservasService.eliminar(reservaId).subscribe({
        next: () => this.cargarReservas(),
        error: (err) => console.error('Error eliminando reserva:', err)
      });
    }
  }

  // --- CRUD DE PRODUCTOS ---

  guardarProducto(): void {
    if (!this.nuevoProducto.nombre_pieza || !this.nuevoProducto.precio) {
      alert('Por favor completa el nombre de la pieza y el precio.');
      return;
    }

    const imgsValidas = this.nuevoProducto.imagenes?.filter(img => img && img.trim() !== '') || [];
    const payload: GuardarProductoPayload = {
      artesano_id: this.tallerId,
      taller_id: this.tallerId,
      nombre_pieza: this.nuevoProducto.nombre_pieza,
      descripcion: this.nuevoProducto.descripcion,
      precio: this.nuevoProducto.precio,
      calidad: this.nuevoProducto.calidad,
      imagen_url: imgsValidas.length > 0 ? imgsValidas[0] : '',
      imagenes: imgsValidas
    };

    if (this.modoEdicion && this.productoEditandoId) {
      this.productosService.actualizar(this.productoEditandoId, payload).subscribe({
        next: () => {
          alert('Producto actualizado exitosamente');
          this.cancelarEdicion();
          this.cargarProductos();
        },
        error: (err) => console.error('Error actualizando producto:', err)
      });
    } else {
      this.productosService.crear(payload).subscribe({
        next: () => {
          alert('Producto agregado exitosamente');
          this.cancelarEdicion();
          this.cargarProductos();
        },
        error: (err) => console.error('Error guardando producto:', err)
      });
    }
  }

  prepararEdicion(prod: Producto): void {
    this.modoEdicion = true;
    this.productoEditandoId = prod.id || null;
    let imgs: string[] = [''];
    if (prod.imagenes && prod.imagenes.length > 0) {
      imgs = [...prod.imagenes];
    } else if (prod.imagen_url) {
      imgs = [prod.imagen_url];
    }

    this.nuevoProducto = {
      nombre_pieza: prod.nombre_pieza,
      descripcion: prod.descripcion,
      precio: prod.precio,
      calidad: prod.calidad,
      imagen_url: prod.imagen_url || '',
      imagenes: imgs
    };
    this.seccionActiva = 'productos';
    this.menuAbierto = false;
  }

  cancelarEdicion(): void {
    this.modoEdicion = false;
    this.productoEditandoId = null;
    this.nuevoProducto = {
      nombre_pieza: '',
      descripcion: '',
      precio: 0,
      calidad: 'Fina',
      imagen_url: '',
      imagenes: ['']
    };
  }

  eliminarProducto(productoId?: number): void {
    if (!productoId) return;
    if (confirm('¿Estás seguro de eliminar este producto del catálogo?')) {
      this.productosService.eliminar(productoId).subscribe({
        next: () => this.cargarProductos(),
        error: (err) => console.error('Error eliminando producto:', err)
      });
    }
  }

  onFileSelected(event: any, index: number): void {
    const file: File = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        if (!this.nuevoProducto.imagenes) this.nuevoProducto.imagenes = [];
        this.nuevoProducto.imagenes[index] = e.target.result;
        this.cdr.detectChanges();
      };
      reader.readAsDataURL(file);
    }
  }

  agregarCampoImagen(): void {
    if (!this.nuevoProducto.imagenes) this.nuevoProducto.imagenes = [''];
    if (this.nuevoProducto.imagenes.length < 3) this.nuevoProducto.imagenes.push('');
  }

  eliminarCampoImagen(index: number): void {
    if (this.nuevoProducto.imagenes && this.nuevoProducto.imagenes.length > 1) {
      this.nuevoProducto.imagenes.splice(index, 1);
    }
  }

  trackByIndex(index: number): number {
    return index;
  }

  // --- MI TALLER ---

  cargarTaller(): void {
    if (!this.tallerId) return;
    this.cargandoTaller = true;
    this.talleresService.obtener(this.tallerId).subscribe({
      next: (taller) => {
        const { id, ...editable } = taller;
        this.tallerForm = editable;
        this.nombreTallerSesion = taller.nombre_taller || this.nombreTallerSesion;
        this.cargandoTaller = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargandoTaller = false;
        this.mensajeTaller = 'No se pudieron cargar los datos del taller.';
        this.errorTaller = true;
        this.cdr.detectChanges();
      }
    });
  }

  guardarTaller(): void {
    if (!this.tallerForm) return;
    this.guardandoTaller = true;
    this.mensajeTaller = '';
    this.talleresService.actualizar(this.tallerId, this.tallerForm).subscribe({
      next: (taller) => {
        this.guardandoTaller = false;
        this.errorTaller = false;
        this.nombreTallerSesion = taller.nombre_taller;
        this.mensajeTaller = 'Cambios guardados. Ya se ven en el mapa y el catálogo.';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.guardandoTaller = false;
        this.errorTaller = true;
        this.mensajeTaller = err?.error?.error || 'No se pudieron guardar los cambios.';
        this.cdr.detectChanges();
      }
    });
  }

  // --- MI CUENTA ---

  cambiarPassword(): void {
    this.errorPassword = true;
    if (this.passwordNueva !== this.passwordConfirmacion) {
      this.mensajePassword = 'Las contraseñas nuevas no coinciden.';
      return;
    }
    this.guardandoPassword = true;
    this.mensajePassword = '';
    this.authService.cambiarPassword(this.passwordActual, this.passwordNueva).subscribe({
      next: (res) => {
        this.guardandoPassword = false;
        this.errorPassword = false;
        this.mensajePassword = res.message;
        this.passwordActual = this.passwordNueva = this.passwordConfirmacion = '';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.guardandoPassword = false;
        this.errorPassword = true;
        this.mensajePassword = err?.error?.error || 'No se pudo cambiar la contraseña.';
        this.cdr.detectChanges();
      }
    });
  }

  cerrarSesion(): void {
  this.authService.logout(); // si tu servicio usa otro nombre (ej. cerrarSesion), llámalo aquí
  this.router.navigate(['/login']);
}
}