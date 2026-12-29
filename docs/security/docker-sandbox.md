# Sandbox Docker para Executors (SA-058)

El sandbox es opcional, por proyecto y solo se activa desde la configuración del
operador. Sin `sandbox`, Claude y Codex conservan su ejecución local.

## Preparación

Requiere Docker Engine o Docker Desktop con contenedores Linux y el comando
`docker` en PATH. No cambia puertos ni requiere variables de entorno nuevas.
Desde un checkout compilado o el paquete instalado:

```sh
pixel-agents sandbox build
pixel-agents sandbox status
pixel-agents sandbox login claude
pixel-agents sandbox login codex
```

El operador ejecuta el login interactivo y completa la autenticación directamente
con el proveedor. Pixel Agents no recibe credenciales. Se crean perfiles dedicados:
`~/.pixel-agents/sandbox/claude-home` y `~/.pixel-agents/sandbox/codex-home`.
Nunca se enlazan los perfiles reales `~/.claude` o `~/.codex`. En Linux esos
directorios y el worktree deben permitir acceso al uid/gid 1000; si el operador
usa otro uid, debe preparar su propiedad/permisos antes del login.

`status` informa alcance del daemon, presencia de la imagen predeterminada y
existencia del directorio de configuración de cada perfil; no verifica la vigencia
de la sesión OAuth. No imprime credenciales. Para renovar la sesión, repetir login.

En `~/.pixel-agents/config.json`, junto a las opciones existentes del proyecto:

```json
{
  "projects": {
    "mi-proyecto": {
      "autonomyLevel": "A1",
      "allowedExecutors": ["claude", "codex"],
      "sandbox": {
        "kind": "docker",
        "image": "pixel-agents-executor:sa-058",
        "cpus": 2,
        "memoryMb": 2048,
        "pidsLimit": 256,
        "network": "default"
      }
    }
  }
}
```

Todos los campos excepto `kind` son opcionales; el ejemplo muestra los defaults.
CPU debe ser positiva, RAM un entero de al menos 64 MiB y pids un entero positivo.
No se aceptan mounts ni flags Docker arbitrarios. Una configuración inválida
bloquea el proyecto; no provoca una ejecución local como alternativa.

## Límites y rutas

- Usuario 1000:1000, raíz `--read-only`, sin capabilities, con no-new-privileges.
- Worktree de la Task en `/work`, escribible; `/tmp` tmpfs de 256 MiB.
- Perfil dedicado en `/home/agent`, escribible para OAuth, configuración y sesiones.
  Es la excepción persistente necesaria al filesystem de trabajo. Contiene secretos
  del proveedor: el agente puede leerlos. No compartir el perfil con otros servicios.
- Ajustes y contexto en `/opt/pixel-agents/runtime`, hooks en
  `/opt/pixel-agents/hooks`, ambos de solo lectura. El hook usa Node de la imagen.
  El tripwire del host traduce `/work` al worktree real para conservar realpath y
  las comprobaciones de rutas protegidas. Los flags sandbox de Codex siguen activos.
- Capturas del diseñador (SA-185): solo los PNG de esa revisión se copian al directorio
  privado de ejecución, montado en `/opt/pixel-agents/runtime`, y el agente recibe esas
  rutas en `images`. Se rechazan enlaces y otros tipos de archivo. El Brain no se monta.
- Entorno: solo LANG, LC_ALL y TZ del host, más HOME y CODEX_HOME internos.
  Nunca se reenvían el token del operador, claves API ni rutas de perfiles del host.
- CPU/RAM/pids se aplican mediante Docker. El timeout de la Execution y su deadline
  se aplican también con `timeout` dentro del contenedor, incluso si muere el worker.
  Los comandos de preparación/login tienen un límite predeterminado de 15 minutos.
- Nombre `pa-exec-<executionId>`, label `pixel-agents.execution=<executionId>`.
  La cancelación elimina el contenedor además de cerrar el cliente Docker. La
  recuperación de leases busca también por label. Un marcador duradero de lanzamiento
  permite hacerlo si se elimina la configuración antes de recuperar.

La red `default` usa el bridge Docker porque los CLIs necesitan las APIs del modelo.
**No existe allowlisting real de egress.** `network: "none"` elimina conectividad,
incluida la API del modelo. Docker Desktop comparte kernel dentro de su VM; no es
aislamiento por VM ni protección frente a un operador host malicioso. La imagen y
el daemon pertenecen a la autoridad del operador. Cambiar versiones fijadas exige
reconstruir y volver a validar compatibilidad de los CLIs.

## Diagnóstico

- Daemon no disponible: iniciar Docker Desktop/Engine y ejecutar `sandbox status`.
- Imagen ausente: ejecutar `sandbox build`. El Dockerfile viaja en el paquete npm.
  Para una imagen personalizada, construirla con Docker y seleccionar su nombre
  en config; debe incluir Node, los CLIs y `/usr/bin/timeout`.
- Perfil ausente o sesión caducada: repetir `sandbox login <executor>`.
- Permission denied: revisar uid 1000 y permisos del perfil/worktree. Los ajustes
  privados de ejecución se hacen legibles dentro del mount de solo lectura.
- Recuperación bloqueada: restaurar acceso al daemon antes de reutilizar la Task.
  No tratar la muerte del cliente Docker como prueba de cierre del contenedor.
- Git dentro del contenedor (SA-QA-058b): el directorio común `.git` del repositorio
  se monta **solo lectura** en `/opt/pixel-agents/repo.git` y `GIT_DIR` apunta al
  gitdir del worktree, con `safe.directory` limitado a ese montaje por entorno.
  El agente puede usar `git status`, `log` y `diff`; cualquier escritura (commit,
  `index.lock`, refs) falla con «Read-only file system», igual que la política
  SA-062 que ya prohíbe escribir `.git/**`. Contrapartida: el agente puede leer el
  historial y metadatos de todas las ramas del repositorio (no los archivos de
  otros worktrees). No guardes secretos en el historial git.

## Validación

Las pruebas unitarias no llaman al daemon y usan runners inyectados. El contrato de
ejecución y registro se parametriza entre Claude/Codex y local/Docker mediante un
transporte falso que ejecuta los fixtures existentes. Esto no prueba aislamiento de
kernel. La prueba real se omite si Docker o la imagen no están disponibles; cuando
están, comprueba uid 1000, raíz no escribible y ausencia de docker.sock.
