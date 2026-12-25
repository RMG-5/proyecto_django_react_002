import uuid
from io import BytesIO

from django.contrib.auth.models import AbstractUser
from django.core.files.base import ContentFile
from django.core.validators import RegexValidator
from django.db import models
from django.utils import timezone
from PIL import Image, ImageOps

# Validador reutilizable para números telefónicos
validador_telefono = RegexValidator(
    regex=r"^(\+?52)?1?\d{10}$",
    message="Ingresa un número de teléfono válido (10 dígitos, sin espacios ni guiones).",
)


# ==========================================
# 1. USUARIOS Y ROLES
# ==========================================


class Usuario(AbstractUser):
    """Modelo de usuario personalizado que extiende AbstractUser para incluir roles y campos adicionales."""

    class Rol(models.TextChoices):
        ADMINISTRADOR = "ADMINISTRADOR", "Administrador (Oficina)"
        ALMACENISTA = "ALMACENISTA", "Almacenista (Campo)"
        TRABAJADOR = "TRABAJADOR", "Trabajador (Campo)"

    rol = models.CharField(
        max_length=20,
        choices=Rol.choices,
        default=Rol.TRABAJADOR,
        verbose_name="Rol en el sistema",
    )
    telefono = models.CharField(
        max_length=20,
        blank=True,
        null=True,
        validators=[validador_telefono],
        verbose_name="Teléfono",
    )
    numero_empleado = models.CharField(
        max_length=50,
        unique=True,
        verbose_name="Número de Empleado",
    )
    is_active = models.BooleanField(
        default=True,
        verbose_name="Trabajador Activo",
        help_text="Desmarca esta casilla en lugar de eliminar al usuario cuando cause baja.",
    )

    class Meta:
        verbose_name = "Usuario"
        verbose_name_plural = "Usuarios"

    # Activa la alerta roja en Oficina y Campo si debe al menos una herramienta
    @property
    def tiene_adeudos_pendientes(self):
        return self.adeudos.filter(estatus_pago="PENDIENTE").exists()

    def __str__(self):
        return f"{self.get_full_name() or self.username} - {self.get_rol_display()}"


class ModeloAuditado(models.Model):
    """Modelo abstracto que agrega campos de auditoría a otros modelos."""

    creado_por = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="%(class)s_creados",
    )
    modificado_por = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="%(class)s_modificados",
    )
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    fecha_actualizacion = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


# ==========================================
# 2. CATÁLOGO DE INSUMOS Y KITS
# ==========================================


class Insumo(ModeloAuditado):
    """Modelo que representa un insumo en el sistema. Puede ser controlado por cantidad o por número de serie único."""

    class Categoria(models.TextChoices):
        EQUIPO_SEGURIDAD = "EQUIPO DE SEGURIDAD", "Equipo de Seguridad"
        HERRAMIENTA = "HERRAMIENTA MENOR", "Herramienta Eléctrica / Manual"
        CONSUMIBLE = "CONSUMIBLE", "Insumos Consumibles"

    class TipoControl(models.TextChoices):
        SERIE = "SERIE", "Por Número de Serie (Activo Único)"
        CANTIDAD = "CANTIDAD", "Por Cantidad (Volumen)"

    nombre = models.CharField(
        unique=True, max_length=150, verbose_name="Nombre del Insumo"
    )
    descripcion = models.TextField(blank=True, verbose_name="Descripción")
    categoria = models.CharField(
        max_length=20,
        choices=Categoria.choices,
        default=Categoria.CONSUMIBLE,
        verbose_name="Categoría",
    )
    tipo_control = models.CharField(
        max_length=20,
        choices=TipoControl.choices,
        default=TipoControl.CANTIDAD,
        verbose_name="Tipo de Control",
    )
    precio_referencia = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0.00,
        verbose_name="Precio de Referencia",
    )
    stock_minimo = models.PositiveIntegerField(
        default=5, verbose_name="Stock Mínimo de Alerta"
    )
    activo = models.BooleanField(default=True)

    class Meta:
        verbose_name = "Insumo"
        verbose_name_plural = "Insumos"

    def __str__(self):
        return self.nombre


class Kit(ModeloAuditado):
    """Modelo que representa un Kit de insumos predefinido."""

    nombre = models.CharField(
        unique=True, max_length=150, verbose_name="Nombre del Kit"
    )
    descripcion = models.TextField(blank=True, null=True, verbose_name="Descripción")
    activo = models.BooleanField(default=True)

    class Meta:
        verbose_name = "Kit"
        verbose_name_plural = "Kits"

    def __str__(self):
        return self.nombre


class DetalleKit(models.Model):
    """Modelo que representa la relación entre un Kit y los insumos que lo componen."""

    kit = models.ForeignKey(Kit, on_delete=models.CASCADE, related_name="items")
    insumo = models.ForeignKey(Insumo, on_delete=models.PROTECT)
    cantidad = models.PositiveIntegerField(default=1, verbose_name="Cantidad en el Kit")

    class Meta:
        unique_together = ("kit", "insumo")
        verbose_name = "Detalle de Kit"
        verbose_name_plural = "Detalles de Kits"

    def __str__(self):
        return f"{self.kit.nombre} -> {self.cantidad}x {self.insumo.nombre}"


# ==========================================
# 3. INVENTARIO REAL (SERIADO Y CONSUMIBLE)
# ==========================================


class ItemUnico(ModeloAuditado):
    """Modelo que representa un ítem único de un insumo controlado por número de serie."""

    class EstadoFisico(models.TextChoices):
        NUEVO = "NUEVO", "Nuevo"
        BUENO = "BUENO", "Usado - Buen Estado"
        DESGASTADO = "DESGASTADO", "Desgastado"
        DANADO = "DANADO", "Dañado / Inservible"

    class EstatusUbicacion(models.TextChoices):
        EN_ALMACEN = "EN_ALMACEN", "En Almacén"
        ASIGNADO = "ASIGNADO", "Asignado a Trabajador"
        EN_REPARACION = "EN_REPARACION", "En Reparación"
        BAJA_DETERIORO = "BAJA_DETERIORO", "Baja por Deterioro"
        BAJA_PERDIDA = "BAJA_PERDIDA", "Baja por Pérdida / Extravío"

    insumo = models.ForeignKey(
        Insumo,
        on_delete=models.PROTECT,
        related_name="items_unicos",
        limit_choices_to={"tipo_control": Insumo.TipoControl.SERIE},
    )
    numero_serie = models.CharField(
        max_length=100, unique=True, verbose_name="Número de Serie"
    )
    estado_fisico = models.CharField(
        max_length=20,
        choices=EstadoFisico.choices,
        default=EstadoFisico.NUEVO,
        verbose_name="Estado Físico",
    )
    estatus_ubicacion = models.CharField(
        max_length=20,
        choices=EstatusUbicacion.choices,
        default=EstatusUbicacion.EN_ALMACEN,
        verbose_name="Estatus de Ubicación",
    )
    fecha_compra = models.DateField(
        null=True, blank=True, verbose_name="Fecha de Compra"
    )
    costo_compra = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        verbose_name="Costo Real de Compra",
    )

    class Meta:
        verbose_name = "Ítem Único (Seriado)"
        verbose_name_plural = "Ítems Únicos (Seriados)"
        indexes = [
            models.Index(
                fields=["insumo", "estatus_ubicacion"], name="idx_item_insumo_estatus"
            ),
        ]

    def __str__(self):
        return f"{self.insumo.nombre} (SN: {self.numero_serie} - {self.get_estatus_ubicacion_display()})"


class StockConsumible(ModeloAuditado):
    """Modelo que representa el stock disponible de un insumo consumible."""

    insumo = models.OneToOneField(
        Insumo,
        on_delete=models.PROTECT,
        related_name="stock_consumible",
        limit_choices_to={"tipo_control": Insumo.TipoControl.CANTIDAD},
    )
    cantidad_disponible = models.PositiveIntegerField(
        default=0, verbose_name="Cantidad Disponible en Almacén"
    )
    fecha_ultima_compra = models.DateField(
        null=True, blank=True, verbose_name="Fecha de Última Compra"
    )
    precio_ultima_compra = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0.00,
        verbose_name="Precio de Última Compra",
    )

    class Meta:
        verbose_name = "Stock de Consumible"
        verbose_name_plural = "Stocks de Consumibles"

    def __str__(self):
        return f"{self.insumo.nombre}: {self.cantidad_disponible} disponible(s)"


# ==========================================
# 4. ÓRDENES, TOKENS, RESGUARDOS Y ADEUDOS
# ==========================================


class OrdenMovimiento(ModeloAuditado):
    """Modelo que representa una orden de movimiento de insumos entre almacén y trabajadores."""

    class TipoMovimiento(models.TextChoices):
        ENTREGA = "ENTREGA", "Entrega (Almacén -> Trabajador)"
        DEVOLUCION = "DEVOLUCION", "Devolución (Trabajador -> Almacén)"
        TRASPASO = "TRASPASO", "Traspaso (Trabajador A -> Trabajador B)"
        REEMPLAZO_ROTURA = "REEMPLAZO_ROTURA", "Reemplazo por Rotura"
        # BAJA_PERDIDA = 'BAJA_PERDIDA', 'Baja o Perdida'

    class EstatusOrden(models.TextChoices):
        PENDIENTE = "PENDIENTE", "Pendiente de Aprobación"
        APROBADA = "APROBADA", "Aprobada / Lista para entrega en Almacén"
        COMPLETADA = "COMPLETADA", "Completada y Firmada"
        RECHAZADA = "RECHAZADA", "Rechazada"
        CANCELADA = "CANCELADA", "Cancelada"

    folio = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    tipo_movimiento = models.CharField(max_length=25, choices=TipoMovimiento.choices)
    estatus = models.CharField(
        max_length=20, choices=EstatusOrden.choices, default=EstatusOrden.PENDIENTE
    )

    trabajador_origen = models.ForeignKey(
        Usuario,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="ordenes_salida",
    )
    trabajador_destino = models.ForeignKey(
        Usuario,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="ordenes_entrada",
    )
    almacenista = models.ForeignKey(
        Usuario,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="ordenes_despachadas",
    )

    motivo = models.TextField(blank=True)
    foto_evidencia = models.ImageField(
        upload_to="evidencias/%Y/%m/", null=True, blank=True
    )

    token_origen = models.CharField(max_length=6, blank=True, null=True)
    token_origen_expira = models.DateTimeField(blank=True, null=True)
    token_origen_validado = models.BooleanField(default=False)

    token_destino = models.CharField(max_length=6, blank=True, null=True)
    token_destino_expira = models.DateTimeField(blank=True, null=True)
    token_destino_validado = models.BooleanField(default=False)

    class Meta:
        verbose_name = "Orden de Movimiento"
        verbose_name_plural = "Órdenes de Movimiento"
        indexes = [
            models.Index(
                fields=["estatus", "-fecha_creacion"], name="idx_orden_estatus_fecha"
            ),
        ]

    def __str__(self):
        return f"Orden {self.get_tipo_movimiento_display()} - {self.estatus}"

    def save(self, *args, **kwargs):
        # Solo optimiza si hay una foto nueva que aún no se ha guardado en disco
        if self.foto_evidencia and not self.foto_evidencia._committed:
            self.foto_evidencia = self._optimizar_foto(self.foto_evidencia)

        super().save(*args, **kwargs)

    def _optimizar_foto(self, imagen_field):
        img = Image.open(imagen_field)

        # Corrige rotación si la foto fue tomada desde un celular
        img = ImageOps.exif_transpose(img)

        # Convierte a RGB si viene con canal alfa (PNG/RGBA)
        if img.mode in ("RGBA", "P"):
            img = img.convert("RGB")

        # Reduce dimensiones manteniendo proporción (máximo 1280px)
        img.thumbnail((1280, 1280), Image.Resampling.LANCZOS)

        # Guarda comprimido en memoria como WebP
        buffer = BytesIO()
        img.save(buffer, format="WEBP", quality=80, optimize=True)
        buffer.seek(0)

        # Usa el folio UUID de la orden para un nombre limpio y único
        nuevo_nombre = f"evidencia_{self.folio}.webp"

        return ContentFile(buffer.read(), name=nuevo_nombre)


class DetalleOrdenMovimiento(models.Model):
    """Modelo que representa los detalles de cada insumo dentro de una orden de movimiento."""

    orden = models.ForeignKey(
        OrdenMovimiento, on_delete=models.CASCADE, related_name="detalles"
    )
    insumo = models.ForeignKey(Insumo, on_delete=models.PROTECT)
    item_unico = models.ForeignKey(
        ItemUnico,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="detalles_asignacion",
    )  # El ítem NUEVO que sale de almacén
    item_unico_reemplazado = models.ForeignKey(
        ItemUnico,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="detalles_reemplazo",
    )  # El ítem DAÑADO que el trabajador devuelve (solo para REEMPLAZO_ROTURA)
    cantidad = models.PositiveIntegerField(default=1)


class ResguardoActual(ModeloAuditado):
    """Modelo que representa el resguardo actual de insumos asignados a un trabajador."""

    trabajador = models.ForeignKey(
        Usuario, on_delete=models.PROTECT, related_name="resguardos"
    )
    insumo = models.ForeignKey(Insumo, on_delete=models.PROTECT)
    item_unico = models.ForeignKey(
        ItemUnico, on_delete=models.PROTECT, null=True, blank=True
    )
    cantidad = models.PositiveIntegerField(default=1)
    fecha_entrega = models.DateTimeField(default=timezone.now)
    almacenista_entrega = models.ForeignKey(
        Usuario, on_delete=models.PROTECT, related_name="entregas_realizadas"
    )
    activo = models.BooleanField(default=True)
    motivo_cierre = models.CharField(max_length=100, blank=True)

    class Meta:
        verbose_name = "Resguardo Actual"
        verbose_name_plural = "Resguardos Actuales"
        indexes = [
            # Acelera el reporte de resguardos por trabajador y las vistas de perfil
            models.Index(
                fields=["trabajador", "activo"], name="idx_resguardo_trab_activo"
            ),
            # Acelera la subconsulta de sumatoria en el Inventario Global
            models.Index(
                fields=["insumo", "activo"], name="idx_resguardo_insumo_activo"
            ),
        ]

    def __str__(self):
        return f"{self.trabajador.username} -> {self.insumo.nombre} (x{self.cantidad})"


class AdeudoTrabajador(ModeloAuditado):
    """Modelo que representa un adeudo pendiente de pago por parte de un trabajador."""

    class EstatusPago(models.TextChoices):
        PENDIENTE = "PENDIENTE", "Pendiente de Pago"
        PAGADO = "PAGADO", "Pagado / Saldado"

    trabajador = models.ForeignKey(
        Usuario, on_delete=models.PROTECT, related_name="adeudos"
    )
    insumo = models.ForeignKey(Insumo, on_delete=models.PROTECT)
    item_unico = models.ForeignKey(
        ItemUnico, on_delete=models.SET_NULL, null=True, blank=True
    )
    costo_herramienta = models.DecimalField(max_digits=10, decimal_places=2)
    estatus_pago = models.CharField(
        max_length=20, choices=EstatusPago.choices, default=EstatusPago.PENDIENTE
    )
    fecha_incidente = models.DateTimeField(default=timezone.now)
    fecha_pago = models.DateTimeField(null=True, blank=True)
    observaciones = models.TextField(blank=True)

    class Meta:
        verbose_name = "Adeudo de Trabajador"
        verbose_name_plural = "Adeudos de Trabajadores"
        indexes = [
            models.Index(
                fields=["trabajador", "estatus_pago"], name="idx_adeudo_trab_estatus"
            ),
        ]

    def __str__(self):
        return f"Adeudo {self.trabajador.username} - ${self.costo_herramienta} ({self.estatus_pago})"


class HistorialMovimientoLog(models.Model):
    """Modelo que representa un registro de historial de movimientos y acciones en el sistema."""

    fecha_hora = models.DateTimeField(auto_now_add=True)
    orden = models.ForeignKey(
        OrdenMovimiento, on_delete=models.SET_NULL, null=True, blank=True
    )
    almacenista = models.ForeignKey(
        Usuario, on_delete=models.PROTECT, related_name="logs_almacenista"
    )
    usuario_origen = models.ForeignKey(
        Usuario,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="logs_origen",
    )
    usuario_destino = models.ForeignKey(
        Usuario,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="logs_destino",
    )
    insumo = models.ForeignKey(Insumo, on_delete=models.PROTECT)
    item_unico = models.ForeignKey(
        ItemUnico, on_delete=models.PROTECT, null=True, blank=True
    )
    cantidad = models.PositiveIntegerField(default=1)
    tipo_accion = models.CharField(
        max_length=50
    )  # Ej. "ENTREGA", "DEVOLUCION", "TRASPASO", "REEMPLAZO_ROTURA", "BAJA\PERDIDA"
    detalle = models.TextField()
    tokens_utilizados = models.CharField(
        max_length=50, blank=True
    )  # Guarda los códigos validados como evidencia

    class Meta:
        ordering = ["-fecha_hora"]
        verbose_name = "Log de Historial"
        verbose_name_plural = "Bitácora de Movimientos"
        indexes = [
            models.Index(fields=["-fecha_hora"], name="idx_log_fecha_desc"),
            models.Index(
                fields=["usuario_origen", "-fecha_hora"], name="idx_log_origen_fecha"
            ),
            models.Index(
                fields=["usuario_destino", "-fecha_hora"], name="idx_log_destino_fecha"
            ),
        ]

    def __str__(self):
        return f"[{self.fecha_hora:%Y-%m-%d %H:%M}] {self.tipo_accion}: {self.insumo.nombre}"
