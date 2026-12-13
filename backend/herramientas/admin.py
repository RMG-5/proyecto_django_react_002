from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import (
    Usuario, Insumo, Kit, DetalleKit, ItemUnico, StockConsumible,
    OrdenMovimiento, DetalleOrdenMovimiento, ResguardoActual,
    AdeudoTrabajador, HistorialMovimientoLog
)


# Permite que el modelo "Usuario" se muestre en el grupo ""Autenticación y Autorización"
original_get_app_list = admin.AdminSite.get_app_list

def custom_get_app_list(self, request, app_label=None):
    app_list = original_get_app_list(self, request, app_label)
    
    user_model_dict = None
    for app in app_list:
        if app['app_label'] == 'herramientas':
            for model in list(app['models']):
                if model['object_name'] == 'Usuario':
                    user_model_dict = model
                    app['models'].remove(model)

    if user_model_dict:
        for app in app_list:
            if app['app_label'] == 'auth':
                app['models'].insert(0, user_model_dict)
                
    return app_list

admin.AdminSite.get_app_list = custom_get_app_list


# Clase base para guardar automáticamente quién crea o modifica desde el Admin.
class AuditadoAdmin(admin.ModelAdmin):
    readonly_fields = ('creado_por', 'modificado_por', 'fecha_creacion', 'fecha_actualizacion',)

    def save_model(self, request, obj, form, change):
        if not change:
            obj.creado_por = request.user
        obj.modificado_por = request.user
        super().save_model(request, obj, form, change)


# Registro del modelo Usuario con campos adicionales en el panel de administración
@admin.register(Usuario)
class CustomUserAdmin(UserAdmin):
    model = Usuario
    list_display = ('username', 'numero_empleado', 'first_name', 'last_name', 'rol', 'telefono', 'is_active', 'is_staff',)
    list_filter = ('rol', 'is_active', 'is_staff',)
    search_fields = ('username', 'first_name', 'last_name', 'numero_empleado', 'email',)

    # Campos adicionales al EDITAR un usuario existente
    fieldsets = UserAdmin.fieldsets + (
        ('Datos Laborales y Rol', {
            'fields': ('rol', 'numero_empleado', 'telefono'),
        }),
    )

    # Campos adicionales al CREAR un usuario nuevo
    add_fieldsets = UserAdmin.add_fieldsets + (
        ('Datos Laborales y Rol', {
            'fields': ('first_name', 'last_name', 'email', 'rol', 'numero_empleado', 'telefono', 'is_active'),
        }),
    )


# 
class DetalleKitInline(admin.TabularInline):
    model = DetalleKit
    extra = 1


#
@admin.register(Kit)
class KitAdmin(AuditadoAdmin):
    list_display = ('nombre', 'descripcion', 'fecha_creacion', 'activo',)
    inlines = [DetalleKitInline]


#
@admin.register(Insumo)
class InsumoAdmin(AuditadoAdmin):
    list_display = ('nombre', 'categoria', 'tipo_control', 'precio_referencia', 'stock_minimo', 'activo',)
    list_filter = ('categoria', 'tipo_control', 'activo')
    search_fields = ('nombre',)


#
@admin.register(ItemUnico)
class ItemUnicoAdmin(AuditadoAdmin):
    list_display = ('insumo', 'numero_serie', 'estado_fisico', 'estatus_ubicacion', 'costo_compra', 'fecha_compra',)
    list_filter = ('estatus_ubicacion', 'estado_fisico', 'insumo',)
    search_fields = ('numero_serie', 'insumo__nombre',)


#
@admin.register(StockConsumible)
class StockConsumibleAdmin(AuditadoAdmin):
    list_display = ('insumo', 'cantidad_disponible', 'precio_ultima_compra', 'fecha_ultima_compra',)
    search_fields = ('insumo__nombre',)


class DetalleOrdenInline(admin.TabularInline):
    model = DetalleOrdenMovimiento
    extra = 1


@admin.register(OrdenMovimiento)
class OrdenMovimientoAdmin(AuditadoAdmin):
    list_display = ('folio', 'tipo_movimiento', 'estatus', 'trabajador_origen', 'trabajador_destino', 'fecha_creacion')
    list_filter = ('tipo_movimiento', 'estatus')
    search_fields = ('folio', 'trabajador_origen__username', 'trabajador_destino__username')
    inlines = [DetalleOrdenInline]


@admin.register(ResguardoActual)
class ResguardoActualAdmin(AuditadoAdmin):
    list_display = ('trabajador', 'insumo', 'item_unico', 'cantidad', 'activo', 'fecha_entrega')
    list_filter = ('activo', 'insumo')
    search_fields = ('trabajador__username', 'insumo__nombre', 'item_unico__numero_serie')
    # autocomplete_fields = ['trabajador', 'insumo', 'item_unico']


@admin.register(AdeudoTrabajador)
class AdeudoTrabajadorAdmin(AuditadoAdmin):
    list_display = ('trabajador', 'insumo', 'costo_herramienta', 'estatus_pago', 'fecha_incidente')
    list_filter = ('estatus_pago',)
    search_fields = ('trabajador__username', 'insumo__nombre')


# Bitácora inmutable: solo lectura en el panel de administración
@admin.register(HistorialMovimientoLog)
class HistorialMovimientoLogAdmin(admin.ModelAdmin):
    list_display = ('fecha_hora', 'tipo_accion', 'insumo', 'cantidad', 'almacenista', 'usuario_origen', 'usuario_destino')
    list_filter = ('tipo_accion', 'fecha_hora')
    search_fields = ('insumo__nombre', 'detalle', 'tokens_utilizados')
    readonly_fields = [f.name for f in HistorialMovimientoLog._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
