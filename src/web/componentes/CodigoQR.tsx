import qrcode from "qrcode-generator";

/** Código QR vectorial de un texto (por ejemplo, el enlace a la ficha de un ítem). Se genera aquí: sin internet ni servicios. */
export function CodigoQR({ texto, etiqueta, className }: { texto: string; etiqueta: string; className?: string }) {
  const qr = qrcode(0, "M"); // tipo 0 = el tamaño mínimo que alcance; M = corrección de errores media
  qr.addData(texto);
  qr.make();
  // El SVG lo produce la librería a partir de números; el texto del usuario nunca entra al marcado.
  return <span role="img" aria-label={etiqueta} className={className} style={{ display: "inline-block", lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: qr.createSvgTag({ scalable: true, margin: 0 }) }} />;
}
