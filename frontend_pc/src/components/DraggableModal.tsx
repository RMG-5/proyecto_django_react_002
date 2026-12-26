import React, { useRef, useState, useEffect } from "react";
import { Modal, Grid, type ModalProps } from "antd";
import Draggable, { type DraggableData, type DraggableEvent } from "react-draggable";

const { useBreakpoint } = Grid;

export const DraggableModal: React.FC<ModalProps> = ({
  title,
  children,
  styles,
  open,
  afterClose,
  ...props
}) => {
  const [disabled, setDisabled] = useState(true);
  const [bounds, setBounds] = useState({ left: 0, top: 0, bottom: 0, right: 0 });
  // Estado controlado para la posición del modal
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const draggleRef = useRef<HTMLDivElement>(null);

  const screens = useBreakpoint();
  const isMobile = !screens.sm;

  // Reinicia la posición al centro cada vez que se abre el modal
  useEffect(() => {
    if (open) {
      setPosition({ x: 0, y: 0 });
    }
  }, [open]);

  const onStart = (_event: DraggableEvent, uiData: DraggableData) => {
    const { clientWidth, clientHeight } = window.document.documentElement;
    const targetRect = draggleRef.current?.getBoundingClientRect();
    if (!targetRect) return;

    setBounds({
      left: -targetRect.left + uiData.x,
      right: clientWidth - (targetRect.right - uiData.x),
      top: -targetRect.top + uiData.y,
      bottom: clientHeight - (targetRect.bottom - uiData.y),
    });
  };

  return (
    <Modal
      {...props}
      open={open}
      afterClose={() => {
        setPosition({ x: 0, y: 0 });
        afterClose?.();
      }}
      styles={{
        content: {
          padding: isMobile ? "16px 12px" : undefined,
        },
        ...styles,
      }}
      title={
        <div
          style={{
            width: "100%",
            cursor: isMobile ? "default" : "move",
            userSelect: "none",
          }}
          onMouseOver={() => !isMobile && disabled && setDisabled(false)}
          onMouseOut={() => setDisabled(true)}
        >
          {title}
        </div>
      }
      modalRender={(modal) => (
        <Draggable
          disabled={isMobile || disabled}
          bounds={bounds}
          nodeRef={draggleRef}
          position={position}
          onDrag={(_e, data) => setPosition({ x: data.x, y: data.y })}
          onStart={onStart}
        >
          <div ref={draggleRef}>{modal}</div>
        </Draggable>
      )}
    >
      {children}
    </Modal>
  );
};
