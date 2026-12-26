import React, { useEffect, useMemo } from "react";
import { Form, Input, Select, Alert, Radio, Grid, App } from "antd";
import {
  ArrowUpOutlined,
  ArrowDownOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { useList, useCustom, useCustomMutation } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import { SeccionEntregaForm } from "./SeccionEntregaForm";
import { SeccionDevolucionForm } from "./SeccionDevolucionForm";
import type {
  Insumo,
  Kit,
  UsuarioAdmin,
  ResguardoEmpleado,
} from "../../../types/models";

interface ModalNuevaOrdenProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const ModalNuevaOrden: React.FC<ModalNuevaOrdenProps> = ({
  open,
  onClose,
  onSuccess,
}) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();

  const screens = Grid.useBreakpoint();
  const esMovil = screens.xs && !screens.sm;

  const tipoMovimiento = Form.useWatch("tipo_movimiento", form) || "ENTREGA";
  const trabajadorId = Form.useWatch("trabajador_id", form);
  const kitsIds: number[] = Form.useWatch("kits_ids", form) || [];
  const itemsSolicitados: Array<{ insumo_id?: number; cantidad?: number }> =
    Form.useWatch("items_solicitados", form) || [];

  const { query: usuariosQuery } = useList<UsuarioAdmin>({
    resource: "oficina/usuarios",
    pagination: { mode: "off" },
    queryOptions: { enabled: open },
  });

  const { query: kitsQuery } = useList<Kit>({
    resource: "oficina/kits",
    pagination: { mode: "off" },
    queryOptions: { enabled: open && tipoMovimiento === "ENTREGA" },
  });

  const { query: insumosQuery } = useList<Insumo>({
    resource: "oficina/insumos",
    pagination: { mode: "off" },
    queryOptions: { enabled: open },
  });

  const { query: resguardoQuery } = useCustom<ResguardoEmpleado[]>({
    url: `/trabajadores/${trabajadorId}/resguardo`,
    method: "get",
    queryOptions: {
      enabled: open && tipoMovimiento === "DEVOLUCION" && Boolean(trabajadorId),
    },
  });

  const { mutate: crearOrden, isPending: guardando } = useCustomMutation();

  const trabajadoresActivos = useMemo(
    () =>
      (usuariosQuery.data?.data || []).filter(
        (u) => u.is_active && u.rol === "TRABAJADOR",
      ),
    [usuariosQuery.data],
  );
  const listaKits = useMemo(
    () => (kitsQuery.data?.data || []).filter((k) => k.activo),
    [kitsQuery.data],
  );
  const listaInsumos = useMemo(
    () => (insumosQuery.data?.data || []).filter((i) => i.activo),
    [insumosQuery.data],
  );
  const resguardoActual = resguardoQuery.data?.data || [];

  useEffect(() => {
    if (open) {
      form.resetFields();
      form.setFieldsValue({
        tipo_movimiento: "ENTREGA",
        kits_ids: [],
        items_solicitados: [],
      });
    }
  }, [open, form]);

  const erroresStock = useMemo(() => {
    if (tipoMovimiento !== "ENTREGA") return [];
    const demanda = new Map<number, number>();

    kitsIds.forEach((kitId) => {
      listaKits
        .find((k) => k.id === kitId)
        ?.items.forEach((item) => {
          demanda.set(
            item.insumo_id,
            (demanda.get(item.insumo_id) || 0) + item.cantidad,
          );
        });
    });

    itemsSolicitados.forEach((item) => {
      if (item?.insumo_id && item?.cantidad) {
        demanda.set(
          item.insumo_id,
          (demanda.get(item.insumo_id) || 0) + item.cantidad,
        );
      }
    });

    const faltantes: string[] = [];
    demanda.forEach((req, insumoId) => {
      const ins = listaInsumos.find((i) => i.id === insumoId);
      if (ins && req > ins.stock_actual) {
        faltantes.push(
          `${ins.nombre}: solicitas ${req}, disponibles ${ins.stock_actual}`,
        );
      }
    });
    return faltantes;
  }, [tipoMovimiento, kitsIds, itemsSolicitados, listaKits, listaInsumos]);

  const handleFinish = (values: any) => {
    if (erroresStock.length > 0) return;

    const kitsSeleccionados =
      values.tipo_movimiento === "ENTREGA" ? values.kits_ids || [] : [];
    const itemsLimpios = (values.items_solicitados || [])
      .filter((i: any) => i && i.insumo_id && i.cantidad > 0)
      .map((i: any) => ({ insumo_id: i.insumo_id, cantidad: i.cantidad }));

    if (kitsSeleccionados.length === 0 && itemsLimpios.length === 0) {
      message.warning(
        "Debes agregar al menos un Kit o un artículo a la orden.",
      );
      return;
    }

    crearOrden(
      {
        url: "/ordenes",
        method: "post",
        values: {
          tipo_movimiento: values.tipo_movimiento,
          trabajador_origen_id:
            values.tipo_movimiento === "DEVOLUCION"
              ? values.trabajador_id
              : null,
          trabajador_destino_id:
            values.tipo_movimiento === "ENTREGA" ? values.trabajador_id : null,
          kits_ids: kitsSeleccionados,
          items_solicitados: itemsLimpios,
          motivo: values.motivo?.trim() || "Orden generada desde oficina",
          auto_aprobar: true,
        },
      },
      {
        onSuccess: () => {
          message.success("Orden generada y enviada a ventanilla de almacén");
          onSuccess();
          onClose();
        },
        onError: (err) =>
          message.error(err.message || "Error al generar la orden"),
      },
    );
  };

  return (
    <DraggableModal
      title="Nueva Orden de Movimiento (Despacho Inmediato)"
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={guardando}
      okText="Generar y Enviar a Almacén"
      okButtonProps={{ disabled: erroresStock.length > 0 }}
      cancelText="Cancelar"
      width={660}
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <Form.Item
          name="tipo_movimiento"
          label="1. ¿Qué operación deseas realizar?"
        >
          <Radio.Group
            buttonStyle="solid"
            onChange={(e) =>
              form.setFieldsValue({
                tipo_movimiento: e.target.value,
                kits_ids: [],
                items_solicitados: e.target.value === "DEVOLUCION" ? [{}] : [],
              })
            }
            style={{
              width: "100%",
              display: "flex",
              flexDirection: esMovil ? "column" : "row",
              gap: esMovil ? 8 : 0,
            }}
          >
            <Radio.Button
              value="ENTREGA"
              style={{
                flex: 1,
                textAlign: "center",
                height: "auto",
                whiteSpace: "normal",
                lineHeight: 1.4,
                paddingBlock: 6,
              }}
            >
              <ArrowUpOutlined /> Entrega / Asignación a Trabajador
            </Radio.Button>
            <Radio.Button
              value="DEVOLUCION"
              style={{
                flex: 1,
                textAlign: "center",
                height: "auto",
                whiteSpace: "normal",
                lineHeight: 1.4,
                paddingBlock: 6,
              }}
            >
              <ArrowDownOutlined /> Devolución hacia Almacén
            </Radio.Button>
          </Radio.Group>
        </Form.Item>

        <Form.Item
          name="trabajador_id"
          label={
            tipoMovimiento === "ENTREGA"
              ? "2. Trabajador que recibe el equipo"
              : "2. Trabajador que devuelve el equipo"
          }
          rules={[{ required: true, message: "Selecciona un trabajador" }]}
        >
          <Select
            showSearch
            placeholder="Buscar empleado por nombre o usuario..."
            optionFilterProp="label"
            onChange={() =>
              tipoMovimiento === "DEVOLUCION" &&
              form.setFieldValue("items_solicitados", [{}])
            }
            options={trabajadoresActivos.map((t) => ({
              value: t.id,
              label:
                t.first_name || t.last_name
                  ? `${t.first_name} ${t.last_name} (${t.username})`
                  : t.username,
            }))}
          />
        </Form.Item>

        {erroresStock.length > 0 && (
          <Alert
            type="error"
            showIcon
            icon={<WarningOutlined />}
            style={{ marginBottom: 16 }}
            message="Stock insuficiente en almacén para completar esta orden"
            description={
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {erroresStock.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            }
          />
        )}

        {tipoMovimiento === "ENTREGA" ? (
          <SeccionEntregaForm
            form={form}
            listaKits={listaKits}
            listaInsumos={listaInsumos}
          />
        ) : (
          <SeccionDevolucionForm
            form={form}
            trabajadorId={trabajadorId}
            cargando={resguardoQuery.isFetching}
            resguardoActual={resguardoActual}
            listaInsumos={listaInsumos}
          />
        )}

        <Form.Item
          name="motivo"
          label="Observaciones / Motivo"
          style={{ marginTop: 16, marginBottom: 0 }}
        >
          <Input.TextArea rows={2} placeholder="Escribe observaciones..." />
        </Form.Item>
      </Form>
    </DraggableModal>
  );
};
