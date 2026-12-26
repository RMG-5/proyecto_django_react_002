import React from "react";
import { Space, Alert, List, Tag, Spin, App } from "antd";
import { useCustom, useCustomMutation, useInvalidate } from "@refinedev/core";
import { DraggableModal } from "../../../components/DraggableModal";
import { formatearMoneda } from "../../../utils/formatters";
import type { UsuarioAdmin, ResguardoEmpleado } from "../../../types/models";

interface ModalBajaUsuarioProps {
  usuario: UsuarioAdmin | null;
  onClose: () => void;
}

export const ModalBajaUsuario: React.FC<ModalBajaUsuarioProps> = ({
  usuario,
  onClose,
}) => {
  const { message } = App.useApp();
  const invalidate = useInvalidate();

  const { query } = useCustom<ResguardoEmpleado[]>({
    url: `/trabajadores/${usuario?.id}/resguardo`,
    method: "get",
    queryOptions: { enabled: Boolean(usuario) },
  });

  const { mutate: procesarBaja, isPending } = useCustomMutation<unknown[]>();
  const resguardos = query.data?.data || [];

  const confirmarBaja = () => {
    if (!usuario) return;
    procesarBaja(
      {
        url: `/oficina/usuarios/${usuario.id}/baja`,
        method: "post",
        values: {},
      },
      {
        onSuccess: (res) => {
          const adeudosGenerados = res.data || [];
          if (adeudosGenerados.length > 0) {
            message.warning(
              `Baja procesada. Se generaron ${adeudosGenerados.length} adeudo(s).`,
            );
          } else {
            message.success("Baja procesada sin adeudos pendientes.");
          }
          invalidate({ resource: "oficina/usuarios", invalidates: ["list"] });
          onClose();
        },
        onError: (err) =>
          message.error(err.message || "Error al procesar la baja"),
      },
    );
  };

  return (
    <DraggableModal
      title={`Protocolo de Baja: ${usuario?.first_name || usuario?.username || ""}`}
      open={Boolean(usuario)}
      onCancel={onClose}
      onOk={confirmarBaja}
      confirmLoading={isPending}
      okText="Confirmar Baja Definitiva"
      okButtonProps={{ danger: true }}
      cancelText="Cancelar"
      destroyOnClose
    >
      {query.isFetching ? (
        <div style={{ textAlign: "center", padding: 20 }}>
          <Spin />
        </div>
      ) : resguardos.length > 0 ? (
        <Space direction="vertical" style={{ width: "100%" }} size="middle">
          <Alert
            type="warning"
            showIcon
            message="¡Atención! Este trabajador aún tiene equipo sin devolver"
            description="Si confirmas la baja ahora, las herramientas listadas abajo se darán de baja por pérdida y se cargarán automáticamente como adeudo financiero al trabajador."
          />
          <List
            size="small"
            bordered
            dataSource={resguardos}
            renderItem={(item) => (
              <List.Item
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    wordBreak: "break-word",
                  }}
                >
                  <strong>{item.cantidad}x</strong> {item.insumo_nombre}{" "}
                  {item.numero_serie ? `(SN: ${item.numero_serie})` : ""}
                </span>

                <Tag color="red" style={{ margin: 0, flexShrink: 0 }}>
                  {formatearMoneda(item.valor_unitario)}
                </Tag>
              </List.Item>
            )}
          />
        </Space>
      ) : (
        <Alert
          type="success"
          showIcon
          message="Trabajador limpio de resguardos"
          description="No tiene herramientas pendientes por entregar. Su cuenta pasará a estado Inactivo conservando su historial."
        />
      )}
    </DraggableModal>
  );
};
