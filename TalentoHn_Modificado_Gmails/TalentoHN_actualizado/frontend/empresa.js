
const API = "http://127.0.0.1:8000";
const token = localStorage.getItem("th_token") || "";

const H = {
    Authorization: "Bearer " + token,
    "Content-Type": "application/json"
};

const $ = id => document.getElementById(id);

let perfilEmpresaExiste = false;
let vacantesActuales = [];
let postulacionesActuales = [];
let candidatosActuales = [];

// MENSAJES
const msg = texto => {
    const el = $("mensaje");
    if (el) el.textContent = texto || "";
};

// ESCAPAR TEXTO HTML
const esc = texto =>
    String(texto ?? "").replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[caracter]));

// RUTAS DE IMÁGENES
function rutaImagen(ruta) {
    if (!ruta) return "";

    ruta = String(ruta).replace(/\\/g, "/");

    if (ruta.startsWith("http://") || ruta.startsWith("https://")) {
        return ruta;
    }

    return API + (ruta.startsWith("/") ? ruta : "/" + ruta);
}

// CONEXIÓN CON FASTAPI
async function api(path, opt = {}) {
    const respuesta = await fetch(API + path, {
        ...opt,
        headers: {
            ...H,
            ...(opt.headers || {})
        }
    });

    const datos = await respuesta.json().catch(() => ({
        detail: "Respuesta inválida del servidor."
    }));

    if (!respuesta.ok) {
        throw Error(datos.detail || "Error en la solicitud.");
    }

    return datos;
}

// CERRAR SESIÓN
function salir() {
    localStorage.removeItem("th_token");
    location.href = "index.html";
}

window.salir = salir;

// NAVEGACIÓN ENTRE PESTAÑAS
function activarPestana(id) {
    document.querySelectorAll("[data-tab]").forEach(boton => {
        boton.classList.toggle("active", boton.dataset.tab === id);
    });

    document.querySelectorAll(".pane").forEach(pane => {
        pane.classList.toggle("active", pane.id === id);
    });
}

document.querySelectorAll("[data-tab]").forEach(boton => {
    boton.addEventListener("click", () => {
        activarPestana(boton.dataset.tab);
    });
});

// MOSTRAR LOGO EN LOS DOS ESPACIOS
function mostrarLogo(ruta) {
    document.querySelectorAll("#logo-preview").forEach(imagen => {
        if (!ruta) {
            imagen.removeAttribute("src");
            imagen.style.display = "none";
            return;
        }

        imagen.onerror = () => {
            imagen.style.display = "none";
            msg("El logo se guardó, pero no se pudo visualizar. Comprueba la ruta del archivo.");
        };

        imagen.onload = () => {
            imagen.style.display = "block";
        };

        imagen.src = rutaImagen(ruta);
    });
}

// ACTUALIZAR ESTADÍSTICAS
function actualizarNumero(id, valor) {
    const elemento = $(id);
    if (elemento) elemento.textContent = valor;
}

// CARGAR INFORMACIÓN DE LA EMPRESA
async function iniciar() {
    if (!token) {
        salir();
        return;
    }

    try {
        const yo = await api("/auth/yo", {
            headers: {
                Authorization: "Bearer " + token
            }
        });

        if (yo.rol !== "empresa") {
            throw Error("Esta cuenta no es empresarial.");
        }

        actualizarNumero("empresa-correo", yo.correo || "");

        let perfil;

        try {
            perfil = await api("/empresas/mi-perfil");
            perfilEmpresaExiste = true;
        } catch (error) {
            activarPestana("perfil");
            msg("Completa primero el perfil de tu empresa.");
            return;
        }

        const nombreEmpresa = perfil.nombre || "empresa";

        actualizarNumero("saludo", "Bienvenida, " + nombreEmpresa);

        const formulario = $("form-empresa");

        if (formulario) {
            Object.keys(perfil).forEach(campo => {
                if (formulario.elements[campo]) {
                    formulario.elements[campo].value = perfil[campo] || "";
                }
            });
        }

        mostrarLogo(perfil.logo);

        await Promise.all([
            cargarVacantes(),
            cargarPostulaciones(),
            buscarCandidatos()
        ]);

    } catch (error) {
        msg(error.message);

        if (error.message.toLowerCase().includes("cuenta")) {
            setTimeout(salir, 1500);
        }
    }
}

// GUARDAR PERFIL EMPRESARIAL
$("form-empresa")?.addEventListener("submit", async evento => {
    evento.preventDefault();

    try {
        const datos = Object.fromEntries(
            new FormData(evento.target)
        );

        await api("/empresas/perfil", {
            method: perfilEmpresaExiste ? "PUT" : "POST",
            body: JSON.stringify(datos)
        });

        perfilEmpresaExiste = true;

        actualizarNumero(
            "saludo",
            "Bienvenida, " + (datos.nombre || "empresa")
        );

        msg("Perfil empresarial guardado correctamente.");

    } catch (error) {
        msg(error.message);
    }
});

// SUBIR LOGO
$("logo-file")?.addEventListener("change", async evento => {
    const archivo = evento.target.files[0];

    if (!archivo) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(archivo.type)) {
        msg("Selecciona una imagen PNG, JPG o WEBP.");
        evento.target.value = "";
        return;
    }

    if (archivo.size > 5 * 1024 * 1024) {
        msg("El logo no debe superar los 5 MB.");
        evento.target.value = "";
        return;
    }

    const formulario = new FormData();
    formulario.append("file", archivo);

    try {
        msg("Subiendo logo...");

        const respuesta = await fetch(API + "/empresas/logo", {
            method: "POST",
            headers: {
                Authorization: "Bearer " + token
            },
            body: formulario
        });

        const datos = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
            throw Error(datos.detail || "No se pudo subir el logo.");
        }

        mostrarLogo(datos.logo);

        msg("Logo guardado correctamente.");

    } catch (error) {
        msg(error.message);
    }
});

// PUBLICAR VACANTE
$("form-vacante")?.addEventListener("submit", async evento => {
    evento.preventDefault();

    const datos = Object.fromEntries(
        new FormData(evento.target)
    );

    ["salario_min", "salario_max"].forEach(campo => {
        datos[campo] = datos[campo] !== ""
            ? Number(datos[campo])
            : null;
    });

    if (
        datos.salario_min !== null &&
        datos.salario_max !== null &&
        datos.salario_max < datos.salario_min
    ) {
        msg("El salario máximo no puede ser menor que el mínimo.");
        return;
    }

    try {
        const respuesta = await api("/vacantes", {
            method: "POST",
            body: JSON.stringify(datos)
        });

        msg(respuesta.mensaje || "Vacante publicada correctamente.");

        evento.target.reset();

        await cargarVacantes();

        activarPestana("vacantes");

    } catch (error) {
        msg(error.message);
    }
});

// FORMATO DE SALARIOS
function salario(minimo, maximo) {
    const formato = numero =>
        "L " + Number(numero).toLocaleString("es-HN", {
            maximumFractionDigits: 2
        });

    if (minimo == null && maximo == null) {
        return "Salario no especificado";
    }

    if (minimo != null && maximo != null) {
        return formato(minimo) + " - " + formato(maximo);
    }

    if (minimo != null) {
        return "Desde " + formato(minimo);
    }

    return "Hasta " + formato(maximo);
}

// ESTADOS
const etiquetasEstadoEmpresa = {
    recibida: "Recibida",
    en_revision: "En revisión",
    preseleccionada: "Preseleccionada / Finalista",
    rechazada: "No seleccionada",
    contratada: "Contratada"
};

function textoEstado(valor) {
    return etiquetasEstadoEmpresa[valor] ||
        String(valor || "Sin estado").replaceAll("_", " ");
}

// CARGAR VACANTES
async function cargarVacantes() {
    try {
        vacantesActuales = await api("/empresas/mis-vacantes");

        if (!Array.isArray(vacantesActuales)) {
            vacantesActuales = [];
        }

        actualizarNumero("num-vacantes", vacantesActuales.length);

        renderVacantes();

    } catch (error) {
        msg(error.message);
    }
}

// MOSTRAR VACANTES
function renderVacantes() {
    const contenedor = $("lista-vacantes");
    if (!contenedor) return;

    const q = ($("filtro-vacante")?.value || "")
        .trim()
        .toLowerCase();

    const estado = $("estado-vacante-filtro")?.value || "";

    const lista = vacantesActuales.filter(v => {
        const texto = `${v.titulo || ""} ${v.ubicacion || ""}`
            .toLowerCase();

        const est = String(v.estado || "").toLowerCase();

        const coincideEstado =
            !estado ||
            est === estado ||
            (estado === "activa" && ["activa", "publicada"].includes(est));

        return texto.includes(q) && coincideEstado;
    });

    contenedor.innerHTML = lista.map(v => `
        <article class="item">

            <span class="status">
                ${esc(textoEstado(v.estado))}
            </span>

            <h3>${esc(v.titulo)}</h3>

            <b>${esc(salario(v.salario_min, v.salario_max))}</b>

            <p>
                ${esc(v.ubicacion || "Ubicación no indicada")}
                · ${esc(v.modalidad || "Modalidad no indicada")}
            </p>

            <p>${esc(v.tipo_empleo || "")}</p>

            <p>${esc(v.descripcion || "")}</p>

            ${v.requisitos ? `
                <p>
                    <strong>Requisitos:</strong>
                    ${esc(v.requisitos)}
                </p>
            ` : ""}

            ${v.fecha_cierre ? `
                <small class="muted">
                    Fecha límite: ${esc(v.fecha_cierre)}
                </small>
            ` : ""}

            ${["cerrada", "vencida", "inactiva"].includes(
                String(v.estado || "").toLowerCase()
            ) ? "" : `
                <div class="item-actions">
                    <button
                        class="btn btn-light"
                        type="button"
                        onclick="cerrarVacante(${Number(v.vacante_id)})">
                        Cerrar vacante
                    </button>
                </div>
            `}

        </article>
    `).join("") || `
        <div class="empty">
            ${vacantesActuales.length
                ? "No hay vacantes que coincidan con esos filtros."
                : "Aún no has publicado vacantes."}
        </div>
    `;
}

// CERRAR VACANTE
async function cerrarVacante(id) {
    if (!Number.isInteger(id) || id <= 0) return;

    if (!confirm("¿Deseas cerrar esta vacante? Dejará de estar disponible para nuevas postulaciones.")) {
        return;
    }

    try {
        const resultado = await api("/vacantes/" + id, {
            method: "DELETE"
        });

        msg(resultado.mensaje || "Vacante cerrada correctamente.");

        await cargarVacantes();

    } catch (error) {
        msg(error.message);
    }
}

window.cerrarVacante = cerrarVacante;

// CARGAR POSTULACIONES
async function cargarPostulaciones() {
    try {
        postulacionesActuales = await api("/empresas/postulaciones");

        if (!Array.isArray(postulacionesActuales)) {
            postulacionesActuales = [];
        }

        actualizarNumero("num-postulaciones", postulacionesActuales.length);

        actualizarEstadisticas();

        renderPostulaciones();

    } catch (error) {
        msg(error.message);
    }
}

// ESTADÍSTICAS
function actualizarEstadisticas() {
    const contar = estado =>
        postulacionesActuales.filter(p => p.estado === estado).length;

    actualizarNumero(
        "num-revision",
        contar("en_revision") + contar("recibida")
    );

    actualizarNumero(
        "num-preseleccionados",
        contar("preseleccionada")
    );

    actualizarNumero(
        "num-contratados",
        contar("contratada")
    );
}

// MOSTRAR POSTULACIONES
function renderPostulaciones() {
    const contenedor = $("lista-postulaciones");
    if (!contenedor) return;

    const q = ($("filtro-postulacion")?.value || "")
        .trim()
        .toLowerCase();

    const estadoFiltro =
        $("filtro-estado-postulacion")?.value || "";

    const lista = postulacionesActuales.filter(p => {
        const texto = `
            ${p.nombres || ""}
            ${p.apellidos || ""}
            ${p.titulo || ""}
            ${p.resumen_profesional || ""}
        `.toLowerCase();

        return texto.includes(q) &&
            (!estadoFiltro || p.estado === estadoFiltro);
    });

    contenedor.innerHTML = lista.map(p => `
        <article class="item">

            <h3>
                ${esc(p.nombres)} ${esc(p.apellidos)}
            </h3>

            <b>${esc(p.titulo)}</b>

            <p>${esc(p.telefono || "Teléfono no indicado")}</p>

            <p>${esc(p.resumen_profesional || "Sin resumen profesional")}</p>

            <p>
                <strong>Estado:</strong>
                <span class="status">${esc(textoEstado(p.estado))}</span>
            </p>

            <label style="display:block;margin-top:10px;font-weight:700;font-size:12px;color:var(--chocolate)">
                Actualizar estado

                <select
                    id="estado-post-${Number(p.postulacion_id)}"
                    style="width:100%;padding:11px;border:1px solid var(--line);border-radius:8px;margin-top:7px">

                    <option value="en_revision" ${p.estado === "en_revision" ? "selected" : ""}>
                        En revisión
                    </option>

                    <option value="preseleccionada" ${p.estado === "preseleccionada" ? "selected" : ""}>
                        Preseleccionada / Finalista
                    </option>

                    <option value="rechazada" ${p.estado === "rechazada" ? "selected" : ""}>
                        No seleccionada
                    </option>

                    <option value="contratada" ${p.estado === "contratada" ? "selected" : ""}>
                        Contratada
                    </option>

                </select>
            </label>

            <textarea
                id="comentario-post-${Number(p.postulacion_id)}"
                placeholder="Comentario opcional para la persona postulante"
                style="width:100%;box-sizing:border-box;margin-top:9px;padding:11px;border:1px solid var(--line);border-radius:8px;min-height:75px"></textarea>

            <div class="item-actions">
                <button
                    class="btn btn-primary"
                    type="button"
                    onclick="cambiarEstadoPostulacion(${Number(p.postulacion_id)})">
                    Guardar estado y notificar
                </button>
            </div>

        </article>
    `).join("") || `
        <div class="empty">
            ${postulacionesActuales.length
                ? "No hay postulaciones que coincidan con los filtros."
                : "Todavía no hay postulaciones."}
        </div>
    `;
}

// CAMBIAR ESTADO DE POSTULACIÓN
async function cambiarEstadoPostulacion(id) {
    try {
        const select = $("estado-post-" + id);
        const comentario = $("comentario-post-" + id);

        if (!select) {
            throw Error("No se encontró la postulación seleccionada.");
        }

        const resultado = await api(
            "/empresas/postulaciones/" + id + "/estado",
            {
                method: "PUT",
                body: JSON.stringify({
                    estado: select.value,
                    comentario: comentario ? comentario.value.trim() : ""
                })
            }
        );

        msg(resultado.mensaje || "Estado actualizado y notificación procesada.");

        await cargarPostulaciones();

    } catch (error) {
        msg(error.message);
    }
}

window.cambiarEstadoPostulacion = cambiarEstadoPostulacion;

// BUSCAR CANDIDATOS
async function buscarCandidatos() {
    try {
        const campoBusqueda = $("q-candidato");

        const busqueda = encodeURIComponent(
            campoBusqueda?.value || ""
        );

        candidatosActuales = await api(
            "/empresas/candidatos?q=" + busqueda
        );

        if (!Array.isArray(candidatosActuales)) {
            candidatosActuales = [];
        }

        actualizarNumero("num-candidatos", candidatosActuales.length);

        const contenedor = $("lista-candidatos");
        if (!contenedor) return;

        contenedor.innerHTML = candidatosActuales.map(c => `
            <article class="item">

                ${c.foto_perfil ? `
                    <img
                        class="avatar"
                        src="${esc(rutaImagen(c.foto_perfil))}"
                        alt="Fotografía del candidato">
                ` : ""}

                <h3>
                    ${esc(c.nombres)} ${esc(c.apellidos)}
                </h3>

                <p>
                    ${esc(c.experiencias || "Experiencia no indicada")}
                </p>

                <p>
                    ${esc(c.habilidades || "Habilidades no indicadas")}
                </p>

                <p>
                    ${esc(c.resumen_profesional || "")}
                </p>

                <small class="muted">
                    ${esc(c.direccion || "")}
                </small>

                <div class="item-actions">
                    <button
                        class="btn btn-light"
                        type="button"
                        onclick="verCandidato(${Number(c.candidato_id)})">
                        Ver currículum completo
                    </button>
                </div>

            </article>
        `).join("") || `
            <div class="empty">
                No hay candidatos visibles que coincidan.
                Los candidatos deben habilitar la visibilidad para empresas.
            </div>
        `;

    } catch (error) {
        msg(error.message);
    }
}

window.buscarCandidatos = buscarCandidatos;

// VER CURRÍCULUM COMPLETO
async function verCandidato(id) {
    try {
        const datos = await api("/empresas/candidatos/" + id);
        const candidato = datos.perfil;

        if (!candidato) {
            throw Error("No se encontró la información del candidato.");
        }

        const contenedor = $("detalle-candidato");
        const modal = $("modal-candidato");

        if (!contenedor || !modal) return;

        $("modal-titulo").textContent =
            `${candidato.nombres || ""} ${candidato.apellidos || ""}`;

        contenedor.innerHTML = `
            <article class="panel-card">

                ${candidato.foto_perfil ? `
                    <img
                        class="avatar"
                        src="${esc(rutaImagen(candidato.foto_perfil))}"
                        alt="Fotografía del candidato">
                ` : ""}

                <p>
                    <b>Teléfono:</b>
                    ${esc(candidato.telefono || "No indicado")}
                </p>

                <p>
                    <b>Dirección:</b>
                    ${esc(candidato.direccion || "No indicada")}
                </p>

                <h3>Resumen profesional</h3>
                <p>${esc(candidato.resumen_profesional || "Sin resumen profesional.")}</p>

                <h3>Experiencia laboral</h3>

                ${(datos.experiencias || []).map(x => `
                    <p>
                        <b>${esc(x.cargo)}</b><br>
                        ${esc(x.empresa)}<br>
                        <span class="muted">
                            ${esc(x.fecha_inicio)} -
                            ${esc(x.fecha_fin || "Actualidad")}
                        </span><br>
                        ${esc(x.descripcion || "")}
                    </p>
                `).join("") || "<p>Sin experiencia registrada.</p>"}

                <h3>Formación académica</h3>

                ${(datos.formacion || []).map(x => `
                    <p>
                        <b>${esc(x.titulo)}</b><br>
                        ${esc(x.institucion)}<br>
                        ${esc(x.estado || "")}
                    </p>
                `).join("") || "<p>Sin formación registrada.</p>"}

                <h3>Habilidades</h3>

                <p>
                    ${(datos.habilidades || []).map(x =>
                        esc(x.nombre) + " · " + esc(x.nivel)
                    ).join(", ") || "Sin habilidades registradas."}
                </p>

            </article>
        `;

        modal.classList.add("abierto");
        modal.setAttribute("aria-hidden", "false");
        document.body.classList.add("modal-abierto");

    } catch (error) {
        msg(error.message);
    }
}

function cerrarCandidato() {
    const modal = $("modal-candidato");
    if (!modal) return;

    modal.classList.remove("abierto");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-abierto");
}

window.verCandidato = verCandidato;
window.cerrarCandidato = cerrarCandidato;
// FILTROS
$("filtro-vacante")?.addEventListener("input", renderVacantes);

$("estado-vacante-filtro")?.addEventListener("change", renderVacantes);

$("filtro-postulacion")?.addEventListener("input", renderPostulaciones);

$("filtro-estado-postulacion")?.addEventListener("change", renderPostulaciones);

$("q-candidato")?.addEventListener("keydown", evento => {
    if (evento.key === "Enter") {
        evento.preventDefault();
        buscarCandidatos();
    }
});
$("modal-candidato")?.addEventListener("click", evento => {
    if (evento.target.id === "modal-candidato") {
        cerrarCandidato();
    }
});

document.addEventListener("keydown", evento => {
    if (evento.key === "Escape") {
        cerrarCandidato();
    }
});
// INICIAR PANEL
iniciar();
