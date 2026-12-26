import React from "react";
import {
  Form,
  Select,
  InputNumber,
  Button,
  Divider,
  Typography,
  Row,
  Col,
} from "antd";
import { PlusOutlined, MinusCircleOutlined } from "@ant-design/icons";
import type { FormInstance } from "antd";
import type { Insumo, Kit } from "../../../types/models";

const { Text } = Typography;

interface SeccionEntregaFormProps {
  form: FormInstance;
  listaKits: Kit[];
  listaInsumos: Insumo[];
}

export const SeccionEntregaForm: React.FC<SeccionEntregaFormProps> = ({
  form,
  listaKits,
  listaInsumos,
}) => {
  const itemsSolicitados = Form.useWatch("items_solicitados", form) || [];

  return (
    <>
      <Form.Item
        name="kits_ids"
        label="3. Asignar Kits Predefinidos (Opcional)"
      >
        <Select
          mode="multiple"
          allowClear
          placeholder="Selecciona uno o más Kits..."
          optionFilterProp="label"
          options={listaKits.map((k) => ({
            value: k.id,
            label: `${k.nombre} (${k.items.length} artículos)`,
          }))}
        />
      </Form.Item>

      <Divider orientation="left" plain>
        <Text type="secondary">Insumos Individuales (Opcional)</Text>
      </Divider>

      <Form.List name="items_solicitados">
        {(fields, { add, remove }) => (
          <>
            {fields.map(({ key, name, ...restField }) => {
              const selectedId = itemsSolicitados[name]?.insumo_id;
              const insumoObj = listaInsumos.find((i) => i.id === selectedId);
              const maxDisponible = insumoObj ? insumoObj.stock_actual : 100;

              return (
                <Row
                  key={key}
                  gutter={[8, 8]}
                  align="middle"
                  style={{ marginBottom: 12 }}
                >
                  {/* Selector de insumo: 100% en móvil, 17 columnas en escritorio */}
                  <Col xs={24} sm={17}>
                    <Form.Item
                      {...restField}
                      name={[name, "insumo_id"]}
                      rules={[{ required: true, message: "Elige insumo" }]}
                      style={{ marginBottom: 0 }}
                    >
                      <Select
                        showSearch
                        placeholder="Selecciona herramienta o consumible..."
                        optionFilterProp="label"
                        options={listaInsumos.map((ins) => ({
                          value: ins.id,
                          disabled: ins.stock_actual <= 0,
                          label: `${ins.nombre} — Disp: ${ins.stock_actual}`,
                        }))}
                      />
                    </Form.Item>
                  </Col>

                  {/* Cantidad: comparte la segunda fila en móvil con el botón eliminar */}
                  <Col xs={21} sm={5}>
                    <Form.Item
                      {...restField}
                      name={[name, "cantidad"]}
                      initialValue={1}
                      rules={[{ required: true, message: "Cant." }]}
                      style={{ marginBottom: 0 }}
                    >
                      <InputNumber
                        min={1}
                        max={Math.max(1, maxDisponible)}
                        style={{ width: "100%" }}
                        placeholder="Cant."
                      />
                    </Form.Item>
                  </Col>

                  {/* Botón eliminar siempre visible (los insumos sueltos son opcionales) */}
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
                </Row>
              );
            })}

            <Button
              type="dashed"
              onClick={() => add({ insumo_id: undefined, cantidad: 1 })}
              block
              icon={<PlusOutlined />}
            >
              Agregar insumo suelto
            </Button>
          </>
        )}
      </Form.List>
    </>
  );
};
