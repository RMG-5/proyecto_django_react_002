import React from "react";
import {
  Form,
  Select,
  InputNumber,
  Button,
  Divider,
  Alert,
  Spin,
  Typography,
  Row,
  Col,
} from "antd";

import { PlusOutlined, MinusCircleOutlined } from "@ant-design/icons";
import type { FormInstance } from "antd";
import type { Insumo, ResguardoEmpleado } from "../../../types/models";

const { Text } = Typography;

interface SeccionDevolucionFormProps {
  form: FormInstance;
  trabajadorId?: number;
  cargando: boolean;
  resguardoActual: ResguardoEmpleado[];
  listaInsumos: Insumo[];
}

export const SeccionDevolucionForm: React.FC<SeccionDevolucionFormProps> = ({
  form,
  trabajadorId,
  cargando,
  resguardoActual,
  listaInsumos,
}) => {
  const itemsSolicitados = Form.useWatch("items_solicitados", form) || [];

  return (
    <>
      <Divider orientation="left" plain>
        <Text type="secondary">3. Equipo en resguardo del trabajador</Text>
      </Divider>

      {!trabajadorId ? (
        <Alert
          type="info"
          showIcon
          message="Selecciona primero al trabajador para consultar su equipo asignado."
        />
      ) : cargando ? (
        <div style={{ textAlign: "center", padding: 16 }}>
          <Spin />
        </div>
      ) : resguardoActual.length === 0 ? (
        <Alert
          type="warning"
          showIcon
          message="Este trabajador no tiene herramientas o materiales bajo resguardo."
        />
      ) : (
        <Form.List name="items_solicitados">
          {(fields, { add, remove }) => (
            <>
              {fields.map(({ key, name, ...restField }) => {
                const selectedResguardoId =
                  itemsSolicitados[name]?.resguardo_id;
                const resguardoItem = resguardoActual.find(
                  (r) => r.id === selectedResguardoId,
                );

                return (
                  <Row
                    key={key}
                    gutter={[8, 8]}
                    align="middle"
                    style={{ marginBottom: 12 }}
                  >
                    {/* Selector de herramienta: 100% en móvil, ~70% en escritorio */}
                    <Col xs={24} sm={17}>
                      <Form.Item
                        {...restField}
                        name={[name, "resguardo_id"]}
                        rules={[
                          { required: true, message: "Elige equipo asignado" },
                        ]}
                        style={{ marginBottom: 0 }}
                      >
                        <Select
                          placeholder="Selecciona herramienta a devolver..."
                          onChange={(resgId) => {
                            const encontrado = resguardoActual.find(
                              (r) => r.id === resgId,
                            );
                            const insumoMatch = listaInsumos.find(
                              (ins) =>
                                ins.id === encontrado?.insumo_id ||
                                ins.nombre === encontrado?.insumo_nombre,
                            );
                            form.setFieldValue(
                              ["items_solicitados", name, "insumo_id"],
                              insumoMatch?.id,
                            );
                            form.setFieldValue(
                              ["items_solicitados", name, "cantidad"],
                              1,
                            );
                          }}
                          options={resguardoActual.map((r) => ({
                            value: r.id,
                            label: `${r.insumo_nombre}${r.numero_serie ? ` (SN: ${r.numero_serie})` : ""} — Asignados: ${r.cantidad}`,
                          }))}
                        />
                      </Form.Item>
                    </Col>

                    <Form.Item {...restField} name={[name, "insumo_id"]} hidden>
                      <input type="hidden" />
                    </Form.Item>

                    {/* Cantidad: ocupa casi todo el ancho en móvil si hay botón eliminar, o 100% si es el único */}
                    <Col
                      xs={fields.length > 1 ? 21 : 24}
                      sm={fields.length > 1 ? 5 : 7}
                    >
                      <Form.Item
                        {...restField}
                        name={[name, "cantidad"]}
                        initialValue={1}
                        rules={[{ required: true }]}
                        style={{ marginBottom: 0 }}
                      >
                        <InputNumber
                          min={1}
                          max={resguardoItem?.cantidad || 1}
                          disabled={Boolean(resguardoItem?.numero_serie)}
                          style={{ width: "100%" }}
                          placeholder="Cant."
                        />
                      </Form.Item>
                    </Col>

                    {/* Botón eliminar alineado a la derecha */}
                    {fields.length > 1 && (
                      <Col xs={3} sm={2} style={{ textAlign: "right" }}>
                        <MinusCircleOutlined
                          onClick={() => remove(name)}
                          style={{
                            color: "#ff4d4f",
                            fontSize: 18,
                            cursor: "pointer",
                          }}
                        />
                      </Col>
                    )}
                  </Row>
                );
              })}

              <Button
                type="dashed"
                onClick={() => add({})}
                block
                icon={<PlusOutlined />}
                disabled={fields.length >= resguardoActual.length}
              >
                Devolver otro artículo asignado
              </Button>
            </>
          )}
        </Form.List>
      )}
    </>
  );
};
