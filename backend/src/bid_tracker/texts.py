"""Every text the server writes for people, so the wording can change without touching the rules.

Words in braces are values the program fills in: they may move or disappear, but not be renamed.
"""

from collections.abc import Sequence

# Sign-in and invitations
SIGN_IN_NEEDED = "Inicia sesión para continuar."
SIGN_IN_FAILED = "El correo o la contraseña no coinciden. Tras varios intentos hay que esperar 15 minutos."
INVITATION_INVALID = "Esta invitación venció o ya se usó. Pide una nueva."

# Files
SECOP_UNAVAILABLE = "SECOP no respondió. Intenta de nuevo."
FILE_TOO_LARGE = "El archivo supera los 50 MB."
FILE_DAMAGED = "El archivo está dañado o protegido con contraseña."
FILE_UNSUPPORTED = "Por ahora leemos PDF, Word (.docx), Excel (.xlsx, .xlsm) y ZIP."
ZIP_TOO_LARGE = "El archivo comprimido es demasiado grande."
ZIP_UNUSABLE = "El ZIP no tiene archivos que podamos leer, o tiene demasiados."

RUP_UNREADABLE = "No pudimos leer las cifras de este RUP. Revisa que sea el certificado completo en PDF."
RUP_CONTRACT = "contrato {number} del RUP, con {client}"

# Alert emails
ALERT_SUBJECT_ONE = "{count} licitación nueva para {company}"
ALERT_SUBJECT_MANY = "{count} licitaciones nuevas para {company}"
ALERT_PLACE = "{entity}, {department}"
ALERT_FACTS = "Encaje {score} de 100. {value}. Fecha límite: {deadline}"
ALERT_NO_VALUE = "Cuantía sin publicar"
ALERT_MORE = "Y {count} más en IO Bid."
ALERT_OPEN_APP = "Abrir IO Bid: {url}"
ALERT_DRAFT = "Borrador: la fecha es para comentarios. Buen momento para prepararse."
ALERT_UNPUBLISHED = "La entidad aún no lo publica. Confirma en SECOP cuándo abre."
ALERT_INTEREST = "Requiere manifestar interés; ese plazo cierra antes. Confirma la fecha en SECOP."
ALERT_LIMITED = "Solo pueden ofertar las empresas que manifestaron interés a tiempo."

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
    "La entidad publicó {value}. Es {times} veces todo lo que ha adjudicado en procesos competitivos desde {since} "
    "({awarded}) y más de diez veces {whose_limit} de {kind} cuantía ({limit}). Confirma el valor en los documentos."
)
PLAN_CONTRADICTS_ITSELF = (
    "El plan la anuncia como mínima cuantía por {value}, pero esa modalidad llega hasta {limit}. "
    "El valor o la modalidad no son correctos."
)
PLAN_OVER_LIMIT = (
    "Supera el límite de {kind} cuantía ({limit}). "
    "El valor o la modalidad pueden cambiar cuando se publique el proceso."
)

# Requirements
QUOTE_NOT_FOUND = "El texto citado no aparece en esa página. Revísalo en el documento."
TEAM_MUST_CHECK = "Alguien del equipo debe revisarlo."
TEAM_SAID_YES = "El equipo confirmó que cumple."
TEAM_SAID_NO = "El equipo confirmó que no cumple."
STATEMENTS_MISSING = "Faltan los datos financieros de {members}."
AT_MOST = "máximo"
AT_LEAST = "mínimo"
INDICATOR_COMPARED = "El indicador es {value} en {year}; piden {rule} {limit}."
ACCOUNTS_ADDED_UP = "Sumamos las cuentas de los integrantes. Confirma que el pliego no las pondere."
NO_CURRENT_LIABILITIES = "No hay pasivos corrientes, y eso suele habilitar. Confírmalo en el pliego."
NO_INTEREST = "No hay gastos de intereses, y eso suele habilitar. Confírmalo en el pliego."
NO_INTEREST_BUT_LOSS = "No hay gastos de intereses, pero la utilidad operacional es negativa."
EQUITY_NOT_POSITIVE = "El patrimonio no es positivo, así que la rentabilidad no se puede calcular."
NO_ASSETS = "El activo total es cero, así que el indicador no se puede calcular."
CONTRACTS_MISSING = "Faltan los contratos ejecutados."
NO_CONTRACT_WITH_CODES = "Ningún contrato tiene los códigos UNSPSC que piden."
EXPERIENCE_ENOUGH = (
    "Suman {total} SMMLV y piden {needed}: {contracts}. Confirma que su objeto sea el que exige el pliego."
)
EXPERIENCE_UNEVEN = (
    "La experiencia alcanza, pero no está repartida como piden: un integrante debe aportar al menos el {main} % "
    "y cada uno de los demás el {others} %."
)
EXPERIENCE_SHORT = "Los contratos que sirven suman {total} SMMLV y no alcanzan lo que piden."


def listed(names: Sequence[str]) -> str:
    return ", ".join(names)
