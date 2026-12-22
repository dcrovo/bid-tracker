"""Read the public index of files attached to SECOP II processes."""

from datetime import datetime
from urllib.parse import urlencode

from bid_tracker.documents.catalog import PublishedFile
from bid_tracker.secop.client import FetchJson, fetch_json

FILES_URL = "https://www.datos.gov.co/resource/dmgg-8hin.json"
MAX_FILES = 5000


def published_files(process_id: str, fetch: FetchJson = fetch_json) -> list[PublishedFile]:
    rows = fetch(f"{FILES_URL}?{urlencode({'proceso': process_id, '$limit': MAX_FILES})}")
    return [
        PublishedFile(
            id=row["id_documento"],
            name=row["nombre_archivo"],
            size=int(row["tamanno_archivo"]),
            uploaded_on=datetime.fromisoformat(row["fecha_carga"]).date(),
            url=row["url_descarga_documento"]["url"],
        )
        for row in rows
    ]
