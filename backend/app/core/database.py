from sqlalchemy import Engine, create_engine


def build_engine(url: str) -> Engine:
    # hide_parameters evita que los valores lleguen a los registros.
    return create_engine(
        url, pool_pre_ping=True, hide_parameters=True, connect_args={"connect_timeout": 3}
    )
