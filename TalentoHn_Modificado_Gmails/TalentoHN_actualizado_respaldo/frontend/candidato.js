
const API = "http://127.0.0.1:8000";
const token = localStorage.getItem("th_token") || "";

const $ = id => document.getElementById(id);

let perfilExiste = false;

const msg = texto => {
    const elemento = $("mensaje");
    if (elemento) elemento.textContent = texto;
};

const esc = valor =>
    String(valor ?? "").replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[caracter]));

function rutaImagen(ruta) {
    if (!ruta) return "";

    if (/^https?:\/\//i.test(ruta)) {
        return ruta;
    }

    return API + "/" + String(ruta)
        .replace(/^\/+/, "")
        .replace(/\\/g, "/");
}

// CONEXIÓN CON LA API
async function api(path, opt = {}) {
    const esFormulario = opt.body instanceof FormData;

    const headers = {
        Authorization: "Bearer " + token,
        ...(opt.headers || {})
    };

    if (esFormulario) {
        delete headers["Content-Type"];
    } else if (opt.body) {
        headers["Content-Type"] = "application/json";
    }

    const respuesta = await fetch(API + path, {
        ...opt,
        headers
    });

    const datos = await respuesta.json().catch(() => ({
        detail: "El servidor devolvió una respuesta inválida."
    }));

    if (!respuesta.ok) {
        let detalle = datos.detail || "Ocurrió un error.";

        if (Array.isArray(detalle)) {
            detalle = detalle.map(x => x.msg || "Dato inválido").join(", ");
        }

        const error = new Error(detalle);
        error.status = respuesta.status;
        throw error;
    }

    return datos;
}

// CERRAR SESIÓN
function salir() {
    localStorage.removeItem("th_token");
    location.href = "index.html";
}

// PESTAÑAS
document.querySelectorAll("[data-tab]").forEach(boton => {
    boton.onclick = () => {
        document.querySelectorAll(".tabs button").forEach(x => {
            x.classList.toggle("active", x === boton);
        });

        document.querySelectorAll(".pane").forEach(panel => {
            panel.classList.toggle(
                "active",
                panel.id === boton.dataset.tab
            );
        });
    };
});

// INICIAR PANEL
async function iniciar() {
    if (!token) {
        salir();
        return;
    }

    try {
        const yo = await api("/auth/yo");

        if (yo.rol !== "candidato") {
            throw new Error("Esta cuenta no es de candidato.");
        }

        $("candidato-correo").textContent = yo.correo;

        try {
            const perfil = await api("/candidatos/mi-perfil");

            perfilExiste = true;
            mostrarPerfil(perfil);

        } catch (error) {
            if (error.status === 404) {
                perfilExiste = false;
                msg("Completa tus datos personales para crear tu CV.");
            } else {
                throw error;
            }
        }

        await Promise.all([
            cargarExperiencias(),
            cargarFormacion(),
            cargarHabilidades(),
            buscarVacantes(),
            cargarPostulaciones()
        ]);

    } catch (error) {
        msg(error.message);

        if (error.status === 401) {
            setTimeout(salir, 1500);
        }
    }
}

// MOSTRAR PERFIL
function mostrarPerfil(perfil) {
    const formulario = $("form-perfil");

    Object.keys(perfil).forEach(campo => {
        if (formulario.elements[campo]) {
            formulario.elements[campo].value = perfil[campo] ?? "";
        }
    });

    $("saludo").textContent =
        "Hola, " + perfil.nombres + " " + perfil.apellidos;

    if (perfil.foto_perfil) {
        $("foto-preview").src = rutaImagen(perfil.foto_perfil);
    }
}

// CREAR O ACTUALIZAR PERFIL
$("form-perfil").onsubmit = async evento => {
    evento.preventDefault();

    const datos = Object.fromEntries(
        new FormData(evento.target)
    );

    try {
        if (!datos.nombres || !datos.apellidos) {
            msg("Debes ingresar tus nombres y apellidos.");
            return;
        }

        const ruta = perfilExiste
            ? "/candidatos/mi-perfil"
            : "/candidatos/perfil";

        const metodo = perfilExiste ? "PUT" : "POST";

        const resultado = await api(ruta, {
            method: metodo,
            body: JSON.stringify(datos)
        });

        perfilExiste = true;

        $("saludo").textContent =
            "Hola, " + datos.nombres + " " + datos.apellidos;

        msg(resultado.mensaje || "Perfil guardado correctamente.");

    } catch (error) {
        msg(error.message);
    }
};

// SUBIR FOTOGRAFÍA
$("foto-file").onchange = async evento => {
    const archivo = evento.target.files[0];

    if (!archivo) return;

    const tiposPermitidos = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!tiposPermitidos.includes(archivo.type)) {
        msg("El archivo debe ser una imagen JPG, PNG o WEBP.");
        evento.target.value = "";
        return;
    }

    if (archivo.size > 5 * 1024 * 1024) {
        msg("La imagen no debe superar los 5 MB.");
        evento.target.value = "";
        return;
    }

    const lector = new FileReader();

    lector.onload = e => {
        $("foto-preview").src = e.target.result;
    };

    lector.readAsDataURL(archivo);
};

// BOTÓN PARA SUBIR FOTOGRAFÍA
$("btn-subir-foto").onclick = async () => {
    const archivo = $("foto-file").files[0];

    if (!archivo) {
        msg("Primero selecciona una fotografía.");
        return;
    }

    if (!perfilExiste) {
        msg("Primero guarda tus datos personales.");
        return;
    }

    const formulario = new FormData();
    formulario.append("file", archivo);

    try {
        msg("Subiendo fotografía...");

        const resultado = await api("/candidatos/foto", {
            method: "POST",
            body: formulario
        });

        const perfil = await api("/candidatos/mi-perfil");

        if (perfil.foto_perfil) {
            $("foto-preview").src =
                rutaImagen(perfil.foto_perfil) + "?t=" + Date.now();
        }

        msg(resultado.mensaje || "Fotografía subida correctamente.");

    } catch (error) {
        msg("Error al subir la fotografía: " + error.message);
    }
};

// EXPERIENCIAS LABORALES
$("form-exp").onsubmit = async evento => {
    evento.preventDefault();

    try {
        await api("/candidatos/experiencias", {
            method: "POST",
            body: JSON.stringify(
                Object.fromEntries(new FormData(evento.target))
            )
        });

        evento.target.reset();
        msg("Experiencia agregada correctamente.");

        await cargarExperiencias();

    } catch (error) {
        msg(error.message);
    }
};

async function cargarExperiencias() {
    try {
        const datos = await api("/candidatos/experiencias");

        $("mis-experiencias").innerHTML = datos.map(x => `
            <article class="item">
                <b>${esc(x.cargo)}</b>
                <p>
                    ${esc(x.empresa)} ·
                    ${esc(x.fecha_inicio)} -
                    ${esc(x.fecha_fin || "Actualidad")}
                </p>
                <p>${esc(x.descripcion || "")}</p>
            </article>
        `).join("");

    } catch (error) {
        $("mis-experiencias").innerHTML = "";
    }
}

// FORMACIÓN ACADÉMICA
$("form-edu").onsubmit = async evento => {
    evento.preventDefault();

    try {
        await api("/candidatos/formacion", {
            method: "POST",
            body: JSON.stringify(
                Object.fromEntries(new FormData(evento.target))
            )
        });

        evento.target.reset();
        msg("Formación académica agregada.");

        await cargarFormacion();

    } catch (error) {
        msg(error.message);
    }
};

async function cargarFormacion() {
    try {
        const datos = await api("/candidatos/formacion");

        $("mis-formaciones").innerHTML = datos.map(x => `
            <article class="item">
                <b>${esc(x.titulo)}</b>
                <p>
                    ${esc(x.institucion)} ·
                    ${esc(x.estado)}
                </p>
            </article>
        `).join("");

    } catch (error) {
        $("mis-formaciones").innerHTML = "";
    }
}

// HABILIDADES
$("form-hab").onsubmit = async evento => {
    evento.preventDefault();

    try {
        await api("/candidatos/habilidades", {
            method: "POST",
            body: JSON.stringify(
                Object.fromEntries(new FormData(evento.target))
            )
        });

        evento.target.reset();
        msg("Habilidad agregada correctamente.");

        await cargarHabilidades();

    } catch (error) {
        msg(error.message);
    }
};

async function cargarHabilidades() {
    try {
        const datos = await api("/candidatos/habilidades");

        $("mis-habilidades").innerHTML = datos.map(x => `
            <span class="item">
                ${esc(x.nombre)} · ${esc(x.nivel)}
            </span>
        `).join("");

    } catch (error) {
        $("mis-habilidades").innerHTML = "";
    }
}

// FORMATO DE SALARIO
function salario(minimo, maximo) {
    const formato = numero =>
        "L " + Number(numero).toLocaleString("es-HN");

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

// BUSCAR VACANTES: MOSTRAR SOLO RESUMEN
async function buscarVacantes() {
    try {
        const busqueda = encodeURIComponent(
            $("q-vacante").value || ""
        );

        const datos = await api("/vacantes?q=" + busqueda);

        $("lista-vacantes").innerHTML = datos.map(v => {
            const logo = v.empresa_logo
                ? `<img class="empresa-logo"
                    src="${esc(rutaImagen(v.empresa_logo))}"
                    alt="Logo de ${esc(v.empresa_nombre)}">`
                : `<div class="empresa-logo">TH</div>`;

            return `
                <article class="vacante-card">

                    <button
                        type="button"
                        class="empresa-enlace"
                        onclick="verEmpresa(${Number(v.empresa_id)})">

                        ${logo}

                        <span class="empresa-nombre">
                            ${esc(v.empresa_nombre)}
                        </span>
                    </button>

                    <h3>${esc(v.titulo)}</h3>

                    <p class="vacante-resumen">
                        ${esc((v.descripcion || "Sin descripción")
                            .substring(0, 150))}
                        ${(v.descripcion || "").length > 150 ? "..." : ""}
                    </p>

                    <div class="vacante-etiquetas">
                        <span>${esc(v.ubicacion || "Ubicación no indicada")}</span>
                        <span>${esc(v.modalidad || "Modalidad no indicada")}</span>
                        <span>${esc(v.tipo_empleo || "Tipo no indicado")}</span>
                    </div>

                    <p>
                        <b>Salario:</b>
                        ${esc(salario(v.salario_min, v.salario_max))}
                    </p>

                    <button
                        type="button"
                        class="btn btn-primary"
                        onclick="verVacante(${Number(v.vacante_id)})">
                        Ver detalles
                    </button>

                </article>
            `;
        }).join("") || "No hay vacantes disponibles.";

    } catch (error) {
        msg(error.message);
    }
}

// ABRIR VENTANA MODAL
function abrirModal(contenido) {
    $("contenido-detalle").innerHTML = contenido;
    $("modal-detalle").style.display = "flex";
    document.body.style.overflow = "hidden";
}

// CERRAR VENTANA MODAL
function cerrarModal() {
    $("modal-detalle").style.display = "none";
    $("contenido-detalle").innerHTML = "";
    document.body.style.overflow = "";
}

// CERRAR AL PRESIONAR FUERA DEL CONTENIDO
$("modal-detalle").addEventListener("click", evento => {
    if (evento.target.id === "modal-detalle") {
        cerrarModal();
    }
});

// CERRAR CON ESCAPE
document.addEventListener("keydown", evento => {
    if (evento.key === "Escape") {
        cerrarModal();
    }
});

// VER DETALLES COMPLETOS DE UNA VACANTE
async function verVacante(id) {
    try {
        msg("Cargando detalles...");

        const v = await api("/vacantes/" + id);

        const logo = v.empresa_logo
            ? `<img class="empresa-logo"
                src="${esc(rutaImagen(v.empresa_logo))}"
                alt="Logo de ${esc(v.empresa_nombre)}">`
            : `<div class="empresa-logo">TH</div>`;

        abrirModal(`
            <div class="empresa-portada">
                <button
                    type="button"
                    class="empresa-enlace"
                    onclick="verEmpresa(${Number(v.empresa_id)})">

                    ${logo}

                    <span>
                        <b class="empresa-nombre">
                            ${esc(v.empresa_nombre)}
                        </b>
                        <small>Ver perfil de empresa</small>
                    </span>
                </button>
            </div>

            <h2>${esc(v.titulo)}</h2>

            <div class="vacante-etiquetas">
                <span>${esc(v.ubicacion || "Ubicación no indicada")}</span>
                <span>${esc(v.modalidad || "No especificada")}</span>
                <span>${esc(v.tipo_empleo || "No especificado")}</span>
            </div>

            <div class="modal-seccion">
                <h3>Descripción del puesto</h3>
                <p class="modal-texto">
                    ${esc(v.descripcion || "Sin descripción.")}
                </p>
            </div>

            <div class="modal-seccion">
                <h3>Requisitos</h3>
                <p class="modal-texto">
                    ${esc(v.requisitos || "No se especificaron requisitos.")}
                </p>
            </div>

            <div class="modal-seccion">
                <h3>Salario</h3>
                <p>${esc(salario(v.salario_min, v.salario_max))}</p>
            </div>

            <div class="modal-seccion">
                <h3>Fecha de cierre</h3>
                <p>${esc(v.fecha_cierre || "No especificada")}</p>
            </div>

            <button
                type="button"
                class="btn btn-primary"
                onclick="postular(${Number(v.vacante_id)})">
                Postularme a esta vacante
            </button>
        `);

        msg("");

    } catch (error) {
        msg("No se pudieron cargar los detalles: " + error.message);
    }
}

// VER PERFIL PÚBLICO DE LA EMPRESA
async function verEmpresa(id) {
    try {
        msg("Cargando perfil de empresa...");

        const resultado = await api("/empresas/publicas/" + id);

        const e = resultado.empresa;
        const vacantes = resultado.vacantes || [];

        const logo = e.logo
            ? `<img class="empresa-logo"
                src="${esc(rutaImagen(e.logo))}"
                alt="Logo de ${esc(e.nombre)}">`
            : `<div class="empresa-logo">TH</div>`;

        const sitioWeb = e.sitio_web
            ? `
                <p>
                    <b>Sitio web:</b>
                    <a href="${esc(
                        /^https?:\/\//i.test(e.sitio_web)
                            ? e.sitio_web
                            : "https://" + e.sitio_web
                    )}"
                    target="_blank"
                    rel="noopener noreferrer">
                        ${esc(e.sitio_web)}
                    </a>
                </p>
            `
            : "";

        abrirModal(`
            <div class="empresa-portada">
                ${logo}

                <div>
                    <h2>${esc(e.nombre)}</h2>
                    <p>${esc(e.sector || "Sector no especificado")}</p>
                </div>
            </div>

            <div class="modal-seccion">
                <h3>¿Quiénes somos?</h3>
                <p class="modal-texto">
                    ${esc(e.descripcion || "La empresa aún no ha agregado una descripción.")}
                </p>
            </div>

            <div class="modal-seccion">
                <h3>Información de contacto</h3>

                <p>
                    <b>Teléfono:</b>
                    ${esc(e.telefono || "No especificado")}
                </p>

                <p>
                    <b>Dirección:</b>
                    ${esc(e.direccion || "No especificada")}
                </p>

                ${sitioWeb}
            </div>

            <div class="modal-seccion">
                <h3>Vacantes publicadas (${vacantes.length})</h3>

                <div class="empresa-vacantes">
                    ${vacantes.map(v => `
                        <article class="empresa-vacante">
                            <h4>${esc(v.titulo)}</h4>

                            <p>
                                ${esc(v.ubicacion || "Ubicación no indicada")}
                                ·
                                ${esc(v.modalidad || "Modalidad no indicada")}
                            </p>

                            <p>
                                ${esc((v.descripcion || "")
                                    .substring(0, 120))}
                            </p>

                            <button
                                type="button"
                                class="btn btn-primary"
                                onclick="verVacante(${Number(v.vacante_id)})">
                                Ver vacante
                            </button>
                        </article>
                    `).join("") || "Esta empresa no tiene vacantes publicadas."}
                </div>
            </div>
        `);

        msg("");

    } catch (error) {
        msg("No se pudo cargar la empresa: " + error.message);
    }
}

// POSTULARSE
async function postular(id) {
    try {
        const resultado = await api(
            `/vacantes/${id}/postular`,
            {
                method: "POST",
                body: JSON.stringify({
                    carta_presentacion:
                        "Me interesa esta oportunidad laboral."
                })
            }
        );

        cerrarModal();
        msg(resultado.mensaje || "Postulación enviada correctamente.");

        await cargarPostulaciones();

    } catch (error) {
        msg(error.message);
    }
}

// MIS POSTULACIONES Y RESUMEN
const etiquetasEstado = {
    recibida: "Postulado",
    en_revision: "En revisión",
    preseleccionada: "Finalista",
    rechazada: "No seleccionada",
    contratada: "Contratada"
};

async function cargarEstadisticasPostulaciones() {
    try {
        const stats = await api("/candidatos/estadisticas-postulaciones");
        $("stat-postulado").textContent = stats.postulado ?? 0;
        $("stat-cv-visto").textContent = stats.cv_visto ?? 0;
        $("stat-en-proceso").textContent = stats.en_proceso ?? 0;
        $("stat-finalista").textContent = stats.finalista ?? 0;
    } catch (error) {
        console.error("No se pudieron cargar las estadísticas:", error);
    }
}

async function cargarPostulaciones() {
    try {
        const datos = await api("/candidatos/mis-postulaciones");
        $("lista-postulaciones").innerHTML = datos.map(p => `
            <article class="item">
                <h3>${esc(p.titulo)}</h3>
                <b>${esc(p.empresa)}</b>
                <p><strong>Estado actual:</strong> ${esc(etiquetasEstado[p.estado] || p.estado)}</p>
                <small>Enviada: ${esc(p.fecha_postulacion || "Fecha no disponible")}</small>
                <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">
                    <b>Actividad del proceso</b>
                    ${(p.historial || []).map(h => `
                        <p style="margin:8px 0">
                            <strong>${esc(etiquetasEstado[h.estado_nuevo] || h.estado_nuevo)}</strong>
                            <br><small>${esc(h.cambiado_en || "")}</small>
                            ${h.comentario ? `<br><span class="muted">${esc(h.comentario)}</span>` : ""}
                        </p>
                    `).join("") || "<small>Sin movimientos registrados.</small>"}
                </div>
            </article>
        `).join("") || "Aún no te has postulado.";
        await cargarEstadisticasPostulaciones();
    } catch (error) {
        $("lista-postulaciones").innerHTML = "";
        msg(error.message);
    }
}

// DESCARGAR CURRÍCULUM
async function descargarCV() {
    try {
        const respuesta = await fetch(
            API + "/candidatos/mi-cv.pdf",
            {
                headers: {
                    Authorization: "Bearer " + token
                }
            }
        );

        if (!respuesta.ok) {
            throw new Error(
                "Completa tu perfil antes de descargar el CV."
            );
        }

        const archivo = await respuesta.blob();
        const url = URL.createObjectURL(archivo);

        const enlace = document.createElement("a");
        enlace.href = url;
        enlace.download = "mi_cv.pdf";
        enlace.click();

        URL.revokeObjectURL(url);

    } catch (error) {
        msg(error.message);
    }
}

// INICIAR PANEL
iniciar();
