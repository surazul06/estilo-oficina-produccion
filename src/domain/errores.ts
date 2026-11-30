/** Error de una regla de negocio. La API lo traduce a 400/403/409. */
export class ErrorDominio extends Error {
  constructor(mensaje: string, readonly codigo: "invalido" | "prohibido" | "conflicto" | "no_encontrado" = "invalido") {
    super(mensaje);
    this.name = "ErrorDominio";
  }
}
