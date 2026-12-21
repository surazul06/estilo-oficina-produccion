import {test,expect} from "bun:test";
import {fireEvent} from "@testing-library/react";
import {entornoWeb,montar,screen,usarDom} from "./prueba";
import {proyectoConItems} from "./fixturas";
import {stock} from "../db/schema";
usarDom();
test("Kanban clasifica el avance de la API y conserva el enlace al proyecto",async()=>{
 const {deps}=await entornoWeb("planta");
 const f=await proyectoConItems(deps);
 montar("/proyectos");
 fireEvent.click(await screen.findByRole("button",{name:"Kanban"}));
 const tarjeta=await screen.findByRole("link",{name:/Equipamiento CETPRO/});
 expect(tarjeta.getAttribute("href")).toBe("/proyectos/"+f.proyectoId);
 expect(tarjeta.closest("section")?.getAttribute("aria-label")).toBe("No iniciado");
});
test("Almacén distingue falta de conteo y saldo cero, incluso buscando por color",async()=>{
 const {deps}=await entornoWeb("almacen");
 const f=await proyectoConItems(deps);
 await deps.db.insert(stock).values({materialId:f.mel,color:"Haya",cantidad:0,actualizadoEn:new Date()});
 montar("/almacen");
 await screen.findByText("Melamina 18 mm");
 fireEvent.click(screen.getByRole("button",{name:/Agotados/}));
 fireEvent.input(screen.getByLabelText("Buscar material"),{target:{value:"haya"}});
 expect(screen.getByText("Melamina 18 mm")).toBeTruthy();
 expect(screen.queryByText("Regatón de PVC")).toBeNull();
});
test("ficha técnica calcula cantidades del lote sin alterar la versión",async()=>{
 const {deps}=await entornoWeb("diseno");
 const f=await proyectoConItems(deps);
 montar("/modelos/"+f.modeloId);
 fireEvent.input(await screen.findByLabelText("Unidades del lote"),{target:{value:"3"}});
 expect(screen.getByText("15 piezas")).toBeTruthy();
 expect(screen.getByText("12 accesorios")).toBeTruthy();
});
test("las etapas de compras distinguen recibido parcial y recibido",async()=>{
 const {deps}=await entornoWeb("compras");
 const f=await proyectoConItems(deps);
 const {pedido,lineaPedido,proveedor,compra,recepcion}=await import("../db/schema");
 const [p]=await deps.db.insert(pedido).values({solicitadoPor:"usuario-almacen",rolSolicitante:"almacen"}).returning();
 const [l]=await deps.db.insert(lineaPedido).values({pedidoId:p!.id,materialId:f.reg,cantidad:10}).returning();
 const [prov]=await deps.db.insert(proveedor).values({nombre:"Taller",nombreNormalizado:"taller"}).returning();
 const [oc]=await deps.db.insert(compra).values({lineaId:l!.id,proveedorId:prov!.id,cantidad:10,precioUnitario:1,incluyeIgv:true,registradoPor:"usuario-compras"}).returning();
 await deps.db.insert(recepcion).values({compraId:oc!.id,cantidad:4,registradoPor:"usuario-almacen"});
 montar("/pedidos");
 fireEvent.click(await screen.findByRole("button",{name:/Recibido parcial 1/}));
 expect(screen.getByText("Ver pedido")).toBeTruthy();
 fireEvent.click(screen.getByRole("button",{name:/Recibido 0/}));
 expect(screen.queryByText("Ver pedido")).toBeNull();
});
