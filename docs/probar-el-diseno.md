# Probar el diseño en tu computadora y en los celulares

Necesitas Bun instalado. Los comandos se escriben en la Terminal, **dentro de la carpeta del proyecto**.

```bash
cd ~/estilo-oficina-produccion
```

```bash
git pull && bun install
```

```bash
bun run demo
```

Un solo comando: rehace la base `demo.db` (un usuario por rol y la OP Z0100-164 cargada), compila la pantalla y deja todo andando en un solo puerto. Al terminar imprime algo así:

```text
En esta computadora abre:  http://localhost:4000
Celulares y otras PC (misma Wi-Fi):  http://192.168.1.20:4000
```

- **En tu computadora:** abre la primera dirección.
- **En un celular o en otra PC de la oficina:** conectados a la **misma Wi-Fi**, abren la segunda dirección. La primera vez, el Mac puede preguntar si permites conexiones entrantes: responde **Permitir**.

## Cómo se ve al abrir el enlace

Entra **directo, sin usuario ni clave**, en modo **«Solo lectura»**: se ve todo (proyectos, ítems, planos, materiales, avance) pero no se puede cambiar nada. Para editar, se toca **«Entrar para editar»** (arriba a la derecha) y se usa uno de estos usuarios, todos con la clave `demo1234`:

| Rol | Correo |
|---|---|
| Ventas | ventas@demo.pe |
| Diseño | diseno@demo.pe |
| Coordinación | coordinacion@demo.pe |
| Planta | planta@demo.pe |
| Almacén | almacen@demo.pe |
| Gerencia | gerencia@demo.pe |

## Importante

- El enlace solo funciona **mientras el Mac esté encendido y `bun run demo` siga corriendo**. Para apagarlo: `Ctrl + C`.
- Cada `bun run demo` borra y rehace `demo.db`. No toca ninguna otra base ni se conecta a internet.
- **Quien tenga el enlace puede ver todo**, incluidos los planos. Por eso, mientras es una demo en tu red local, es razonable. Antes de publicarlo en internet hay que decidir quién puede verlo (se puede exigir entrar con `ACCESO_ABIERTO=false`).
