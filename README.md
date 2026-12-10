# Gable

Gestión de obra para arquitectos y jefes de obra en España, con un portal de solo lectura para el cliente.
Diseño completo (modelo de datos, RLS, pantallas, WhatsApp): [documento de arquitectura](https://claude.ai/artifact/T86HcVMx5p63K15aUVVpmU).

| Carpeta | Qué hay |
| --- | --- |
| `web/` | Frontend React + Vite + TypeScript + Tailwind, PWA instalable. Textos en `web/src/i18n/locales/es.json`. |
| `supabase/migrations/` | Esquema de Postgres, funciones y políticas RLS. |
| `supabase/tests/database/` | Tests pgTAP de las políticas RLS. |
| `supabase/seed.sql` | Datos de prueba: 2 organizaciones, 2 obras, 1 cliente por obra. |
| `supabase/templates/` | Emails de acceso en español. |

## Estado

- [x] Fase (a): auth, organizaciones, obras, roles, invitaciones y magic link del cliente
- [ ] Fase (b): presupuesto + importación BC3
- [ ] Fase (c): avance + certificaciones + PDF
- [ ] Fase (d): fotos + diario + incidencias + visibilidad
- [ ] Fase (e): vista cliente completa + aprobaciones
- [ ] Fase (f): WhatsApp (sandbox y Meta)

## Arrancar en local

Requisitos: Node 22 y Docker.

```bash
npm install                 # instala la CLI de Supabase
npx supabase start          # Postgres, Auth y Mailpit en local; aplica migraciones y seed
cp web/.env.example web/.env.local   # pega API_URL y ANON_KEY que imprime el comando anterior
npm --prefix web install
npm run dev                 # http://localhost:5173
```

Los emails (magic links) se ven en Mailpit: http://127.0.0.1:54324

### Usuarios de prueba (contraseña `GableDemo2026!`)

| Usuario | Papel | Qué ve |
| --- | --- | --- |
| ana.ruiz@demo.gable.app | Arquitecta, dirección facultativa (Estudio Lumbre) | Vista profesional, las 2 obras |
| jorge.martin@demo.gable.app | Jefe de obra (Construcciones Ribera) | Vista profesional, las 2 obras, sin poder invitar |
| marta.ibanez@demo.gable.app | Colaboradora (Construcciones Ribera) | Solo lectura de la unifamiliar |
| lucia.fernandez@demo.gable.app | Cliente de la reforma (~82.450 €) | Portal de su obra (entra por `/acceso`) |
| pablo.santos@demo.gable.app | Cliente de la unifamiliar (~398.700 €) | Portal de su obra |

Los clientes no tienen contraseña: entran siempre por enlace mágico.

## Tests

```bash
npx supabase test db          # pgTAP contra el Supabase local
npm run test:db:local         # alternativa sin Docker: Postgres 16 + pgTAP instalados
```

## Desplegar

1. Proyecto de Supabase en región UE. `npx supabase link --project-ref <ref>` y `npx supabase db push`.
2. En Supabase › Authentication › URL Configuration: *Site URL* = URL de Netlify y añade `https://<tu-sitio>/**` a *Redirect URLs*.
3. En Supabase › Authentication › Email Templates: copia `supabase/templates/magic_link.html` y `confirmation.html`.
4. En Netlify: conecta este repositorio (usa `netlify.toml`) y define `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
5. Para producción, configura un SMTP propio en Supabase (el de por defecto limita a pocos emails por hora).

## Decisiones técnicas de la fase (a)

- **Magic link con flujo implícito**, no PKCE: el cliente puede abrir el enlace en un dispositivo distinto del que lo pidió (por ejemplo, el director lo invita desde la oficina y el cliente lo abre en su móvil).
- **Invitación por email sin token propio**: al entrar con un email, `claim_invitations()` acepta todas las invitaciones pendientes para ese email. El magic link ya demuestra que el email es suyo.
- **Altas de organización y obra solo por RPC** (`create_organization`, `create_project`), para que siempre se cree a la vez el miembro owner/director.
- **Los miembros de otra organización** se guardan en `project_members.org_id = null` cuando se invitan por email; se podrá asociar su organización más adelante.
