/* ================================================================
   AJUSTES · lo que Lin puede cambiar sin tocar nada más
   Cambiás un valor, guardás (Commit changes) y en un par de minutos se actualiza el link.
   ================================================================ */
window.AJUSTES = {
  whatsapp: "5491173551963",        // con código de país, solo números

  // Precios en pesos, sin puntos. Mientras todo esté en 0 no se muestra precio
  // y el pedido dice "Te paso el precio por WhatsApp".
  precios: {
    tamanos: {                      // base = precio del cuaderno armado; hoja = cada hoja que se suma
      a6: { base: 0, hoja: 0 },
      a5: { base: 0, hoja: 0 },
      b5: { base: 0, hoja: 0 },
      a4: { base: 0, hoja: 0 },
      carta: { base: 0, hoja: 0 }
    },
    dobleFaz: 0,                    // se suma por hoja si se imprime de los dos lados
    papelColor: 0,                  // se suma por hoja si el papel no es blanco
    anillados: { doble: 0, espiral: 0, metalico: 0, inteligente: 0 },
    tapas: { blanda: 0, dura: 0 },
    separador: 0,                   // cada separador
    imagenPropia: 0                 // portada con la imagen de la clienta
  },

  // Tamaños para imprimir (en milímetros). Podés sacar uno borrando su línea.
  tamanos: [
    { id: "a6", nombre: "A6", mm: [105, 148] },
    { id: "a5", nombre: "A5", mm: [148, 210] },
    { id: "b5", nombre: "B5", mm: [176, 250] },
    { id: "a4", nombre: "A4", mm: [210, 297] },
    { id: "carta", nombre: "Carta", mm: [216, 279] }
  ],

  anillados: [
    { id: "doble", nombre: "Doble anillo", detalle: "metálico, wire-o" },
    { id: "espiral", nombre: "Espiral", detalle: "plástico" },
    { id: "metalico", nombre: "Espiral", detalle: "metálico" },
    { id: "inteligente", nombre: "Inteligente", detalle: "discos: sacas y pones hojas" }
  ],
  coloresAnillado: [["Plateado", "#C9CCD1"], ["Dorado", "#D2AE63"], ["Negro", "#2F2A36"], ["Blanco", "#F7F5F2"], ["Rosa", "#E7A9BC"], ["Lila", "#B79BD0"]],

  tapas: [
    { id: "blanda", nombre: "Blandas", detalle: "cartulina" },
    { id: "dura", nombre: "Duras", detalle: "cartón" }
  ],

  hojasMin: 20,                     // hojas por cuaderno (cada hoja = 2 páginas si es doble faz)
  hojasMax: 200,
  margenAnillado: 12,               // milímetros que se dejan libres del lado del anillado
  sangrado: 3                       // milímetros de sangrado por lado en el PDF para imprenta
};
