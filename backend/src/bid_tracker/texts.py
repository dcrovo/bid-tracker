"""Every text the server writes for people, so the wording can change without touching the rules.

Words in braces are values the program fills in: they may move or disappear, but not be renamed.
"""

from collections.abc import Sequence

# Sign-in and invitations
SIGN_IN_NEEDED = "Hay que iniciar sesión."
SIGN_IN_FAILED = "Correo o contraseña incorrectos. Después de varios intentos toca esperar 15 minutos."
INVITATION_INVALID = "La invitación venció o ya se usó. Pide otra."

# Files
SECOP_UNAVAILABLE = "SECOP no respondió. Intenta de nuevo."
FILE_TOO_LARGE = "El archivo pesa más de 50 MB."
FILE_DAMAGED = "El archivo está dañado o tiene contraseña."
FILE_UNSUPPORTED = "Solo se pueden leer PDF, Word (.docx), Excel (.xlsx, .xlsm) y ZIP."
ZIP_TOO_LARGE = "El ZIP es muy pesado."
ZIP_UNUSABLE = "El ZIP no trae archivos que se puedan leer, o trae demasiados."

RUP_UNREADABLE = "No se pudieron leer las cifras del RUP. Revisa que sea el certificado completo, en PDF."
RUP_CONTRACT = "contrato {number} del RUP, con {client}"

# Alert emails
ALERT_SUBJECT_ONE = "{count} licitación nueva para {company}"
ALERT_SUBJECT_MANY = "{count} licitaciones nuevas para {company}"
ALERT_PLACE = "{entity}, {department}"
ALERT_FACTS = "Encaje: {score} de 100. Presupuesto: {value}. Fecha límite: {deadline}"
ALERT_NO_VALUE = "sin publicar"
ALERT_MORE = "Y {count} más en IO Bid."
ALERT_OPEN_APP = "Abrir IO Bid: {url}"
ALERT_DRAFT = "Pliego en borrador. La fecha es para enviar observaciones."
ALERT_UNPUBLISHED = "La entidad no lo ha publicado. Confirma en SECOP cuándo abre."
ALERT_INTEREST = "Hay que manifestar interés, y ese plazo cierra antes. Confirma la fecha en SECOP."
ALERT_LIMITED = "Solo para quienes manifestaron interés a tiempo."

# Amounts
PESOS = "{amount} pesos"
MILLION_PESOS = "{amount} millón de pesos"
MILLIONS_OF_PESOS = "{amount} millones de pesos"
BILLION_PESOS = "{amount} billón de pesos"
BILLIONS_OF_PESOS = "{amount} billones de pesos"

# Values that look wrong
KIND_MENOR = "menor"
KIND_MINIMA = "mínima"
OWN_LIMIT = "su límite"
USUAL_LIMIT = "el límite usual"
VALUE_UNLIKELY = (
    "Confirma este valor en los documentos. La entidad publicó {value}: {times} veces todo lo que ha adjudicado en "
    "procesos competitivos desde {since} ({awarded}) y más de diez veces {whose_limit} de {kind} cuantía ({limit})."
)
PLAN_CONTRADICTS_ITSELF = (
    "El plan dice mínima cuantía por {value}, pero esa modalidad va hasta {limit}. El valor o la modalidad está mal."
)
PLAN_OVER_LIMIT = (
    "Supera el límite de {kind} cuantía ({limit}). El valor o la modalidad puede cambiar cuando salga el proceso."
)

# Requirements
QUOTE_NOT_FOUND = "Ese texto no está en la página citada. Búscalo en el documento."
TEAM_MUST_CHECK = "Lo tiene que revisar alguien del equipo."
TEAM_SAID_YES = "El equipo confirmó que cumplimos."
TEAM_SAID_NO = "El equipo confirmó que no cumplimos."
STATEMENTS_MISSING = "Faltan los datos financieros de {members}."
AT_MOST = "máximo"
AT_LEAST = "mínimo"
INDICATOR_COMPARED = "Tenemos {value} en {year}. Piden {rule} {limit}."
ACCOUNTS_ADDED_UP = "Se sumaron las cuentas de los integrantes. Confirma que el pliego no las pondere."
NO_CURRENT_LIABILITIES = "No hay pasivo corriente. Por lo general eso habilita, pero confírmalo en el pliego."
NO_INTEREST = "No hay gastos de intereses. Por lo general eso habilita, pero confírmalo en el pliego."
NO_INTEREST_BUT_LOSS = "No hay gastos de intereses, pero la utilidad operacional es negativa."
EQUITY_NOT_POSITIVE = "El patrimonio es cero o negativo. No se puede calcular la rentabilidad."
NO_ASSETS = "El activo total es cero. No se puede calcular el indicador."
CONTRACTS_MISSING = "Faltan los contratos ejecutados."
NO_CONTRACT_WITH_CODES = "Ningún contrato tiene los códigos UNSPSC que piden."
EXPERIENCE_ENOUGH = (
    "Tenemos {total} SMMLV y piden {needed}: {contracts}. Confirma que el objeto sea el que pide el pliego."
)
EXPERIENCE_UNEVEN = (
    "La experiencia alcanza, pero está mal repartida: un integrante debe aportar mínimo el {main} % y cada uno de "
    "los demás, el {others} %."
)
EXPERIENCE_SHORT = "No alcanza la experiencia. Los contratos que sirven suman {total} SMMLV."


def listed(names: Sequence[str]) -> str:
    return ", ".join(names)
