import React, { useState } from "react";
import { Button, List, Tag, Alert, Popconfirm, Typography, Spin, InputNumber, Space, App } from "antd";
import { ExclamationCircleOutlined } from "@ant-design/icons";
import { useCustom, useCustomMutation, useInvalidate } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import { formatearMoneda } from "../../../utils/formatters";
import type { UsuarioAdmin, ResguardoEmpleado } from "../../../types/models";

const { Text } = Typography;

interface ModalAuditoriaResguardoProps {
  usuario: UsuarioAdmin | null;
  onClose: () => void;
}

export const ModalAuditoriaResguardo: React.FC<ModalAuditoriaResguardoProps> = ({
  usuario,
  onClose,
}) => {
  const { message } = App.useApp();
  const invalidate = useInvalidate();

  // Guarda la cantidad seleccionada a reportar por cada resguardo_id
  const [cantidades, setCantidades] = useState<Record<number, number>>({});

  const { query } = useCustom<ResguardoEmpleado[]>({
    url: `/trabajadores/${usuario?.id}/resguardo`,
    method: "get",
    queryOptions: { enabled: Boolean(usuario) },
  });

  const { mutate: reportarIncidente, isPending } = useCustomMutation();
  const resguardos = query.data?.data || [];

  const obtenerCantidad = (item: ResguardoEmpleado) => {
    if (item.numero_serie) return 1;
    return cantidades[item.id] ?? item.cantidad;
  };

  const refrescarTodo = () => {
    setCantidades({});
    query.refetch();
    invalidate({ resource: "oficina/usuarios", invalidates: ["list"] });
  };

  const reportarPerdida = (item: ResguardoEmpleado) => {
    const cantReportar = obtenerCantidad(item);
    reportarIncidente(
      {
        url: "/adeudos/reportar-perdida",
        method: "post",
        values: {
          resguardo_id: item.id,
          cantidad: cantReportar,
          observaciones: `Faltante de ${cantReportar} unidad(es) detectado en auditoría física desde oficina`,
        },
      },
      {
        onSuccess: () => {
          message.warning(`Extravío registrado (${cantReportar} u.). Se generó el adeudo y se activó la alerta.`);
          refrescarTodo();
        },
        onError: (err) => message.error(err.message || "Error al registrar extravío"),
      }
    );
  };

  const reportarRotura = (item: ResguardoEmpleado) => {
    const cantReportar = obtenerCantidad(item);
    reportarIncidente(
      {
        url: "/bajas/reportar-rotura",
        method: "post",
        values: {
          resguardo_id: item.id,
          cantidad: cantReportar,
          motivo: `Baja por deterioro/rotura (${cantReportar} u.) registrada en revisión de oficina`,
        },
      },
      {
        onSuccess: () => {
          message.success(`Baja por deterioro registrada (${cantReportar} u.) y liberada del resguardo.`);
          refrescarTodo();
        },
        onError: (err) => message.error(err.message || "Error al registrar baja por rotura"),
      }
    );
  };

  return (
    <DraggableModal
      title={`Equipo Bajo Resguardo: ${usuario?.first_name || usuario?.username || ""}`}
      open={Boolean(usuario)}
      onCancel={onClose}
      footer={[<Button key="cerrar" onClick={onClose}>Cerrar</Button>]}
      width={720}
    >
      {query.isFetching ? (
        <div style={{ textAlign: "center", padding: 24 }}><Spin /></div>
      ) : resguardos.length === 0 ? (
        <Alert
          type="info"
          showIcon
          message="Sin equipo asignado"
          description="Este empleado no tiene herramientas o materiales bajo su resguardo actualmente."
        />
      ) : (
        <List
          bordered
          dataSource={resguardos}
          renderItem={(item) => {
            const cantSeleccionada = obtenerCantidad(item);
            const montoTotalPerdida = Number(item.valor_unitario) * cantSeleccionada;

            return (
              <List.Item
                actions={[
                  !item.numero_serie && item.cantidad > 1 ? (
                    <Space key="cant" size={4}>
                      <Text type="secondary" style={{ fontSize: 12 }}>Cant:</Text>
                      <InputNumber
                        size="small"
                        min={1}
                        max={item.cantidad}
                        value={cantSeleccionada}
                        onChange={(val) =>
                          setCantidades((prev) => ({ ...prev, [item.id]: val || 1 }))
                        }
                        style={{ width: 62 }}
                      />
                    </Space>
                  ) : null,
                  <Popconfirm
                    key="rotura"
                    title={`¿Dar de baja ${cantSeleccionada} unidad(es) por rotura?`}
                    description="Se libera el resguardo sin generar cobro al trabajador."
                    okText="Sí, baja rotura"
                    cancelText="Cancelar"
                    onConfirm={() => reportarRotura(item)}
                  >
                    <Button size="small" loading={isPending}>Baja Rotura</Button>
                  </Popconfirm>,
                  <Popconfirm
                    key="perdida"
                    title={`¿Reportar extravío de ${cantSeleccionada} unidad(es)?`}
                    description={`Se generará un adeudo por ${formatearMoneda(montoTotalPerdida)} MXN.`}
                    okText="Sí, generar adeudo"
                    okButtonProps={{ danger: true }}
                    cancelText="Cancelar"
                    onConfirm={() => reportarPerdida(item)}
                  >
                    <Button size="small" danger icon={<ExclamationCircleOutlined />} loading={isPending}>
                      Extravío
                    </Button>
                  </Popconfirm>,
                ].filter(Boolean)}
              >
                <List.Item.Meta
                  title={
                    <span>
                      <strong>{item.cantidad}x</strong> {item.insumo_nombre}{" "}
                      {item.numero_serie && <Tag color="blue">SN: {item.numero_serie}</Tag>}
                    </span>
                  }
                  description={
                    <Text type="secondary">
                      Valor unitario: {formatearMoneda(item.valor_unitario)} MXN
                    </Text>
                  }
                />
              </List.Item>
            );
          }}
        />
      )}
    </DraggableModal>
  );
};
