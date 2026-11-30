const API = "http://127.0.0.1:8000";
const token = localStorage.getItem("th_token") || "";

const $ = id => document.getElementById(id);

let perfilExiste = false;
let perfilActual = null;
let empresasDisponibles = [];
let vacantesDisponibles = [];

const imagenPredeterminada =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='110' height='110' viewBox='0 0 110 110'%3E%3Crect width='110' height='110' rx='55' fill='%23eee5dc'/%3E%3Ccircle cx='55' cy='40' r='20' fill='%23b9a18c'/%3E%3Cpath d='M18 105c3-27 18-39 37-39s34 12 37 39' fill='%23b9a18c'/%3E%3C/svg%3E";

const msg = texto => {
    const elemento = $("mensaje");
    if (elemento) elemento.textContent = texto || "";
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
    if (!ruta) return imagenPredeterminada;

    if (/^https?:\/\//i.test(ruta) || ruta.startsWith("data:")) {
        return ruta;
    }

    return API + "/" + String(ruta)
        .replace(/^\/+/, "")
        .replace(/\\/g, "/");
}

// ESTILOS PARA LAS FILAS DE VACANTES
function instalarEstilosVacantes() {
    if ($("estilos-vacantes-filas")) return;

    const estilos = document.createElement("style");
    estilos.id = "estilos-vacantes-filas";

    estilos.textContent = `
        #lista-vacantes.lista-vacantes {
            display: flex;
            flex-direction: column;
            gap: 12px;
            width: 100%;
            margin-top: 22px;
        }

        .vacante-fila {
            display: grid;
            grid-template-columns: 75px minmax(0, 1fr) auto;
            align-items: center;
            gap: 20px;
            width: 100%;
            padding: 21px;
            background: #FFFFFF;
            border: 1px solid #EDE3D2;
            border-radius: 15px;
            transition: .2s ease;
        }

        .vacante-fila:hover {
            border-color: #E5AD36;
            box-shadow: 0 7px 25px rgba(56,41,31,.055);
            transform: translateY(-2px);
        }

        .vacante-fila-logo {
            width: 68px;
            height: 68px;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            object-fit: contain;
            border-radius: 12px;
            background: #FFF8E8;
            padding: 5px;
            color: #38291F;
            font-size: 22px;
            font-weight: 800;
        }

        img.vacante-fila-logo {
            object-fit: contain;
        }

        .vacante-fila-info {
            min-width: 0;
        }

        .vacante-fila-info h3 {
            margin: 0 0 7px;
            color: #38291F;
            font-size: 17px;
            font-weight: 800;
        }

        .vacante-fila-empresa {
            margin: 0 0 7px;
            color: #B77A16;
            font-size: 13px;
            font-weight: 750;
        }

        .vacante-fila-descripcion {
            margin: 0;
            color: #827568;
            font-size: 13px;
            line-height: 1.6;
        }

        .vacante-fila-etiquetas {
            display: flex;
            flex-wrap: wrap;
            gap: 7px;
            margin-top: 10px;
        }

        .vacante-fila-etiquetas span {
            display: inline-block;
            padding: 6px 10px;
            border-radius: 20px;
            background: #FFF8E8;
            color: #594332;
            font-size: 11px;
        }

        .vacante-fila-salario {
            margin: 10px 0 0;
            color: #594332;
            font-size: 13px;
        }

        .vacante-fila-accion {
            display: flex;
            justify-content: flex-end;
            align-items: center;
            white-space: nowrap;
        }

        .vacante-fila-accion button {
            padding: 11px 17px;
            border: 1px solid #E5AD36;
            border-radius: 10px;
            background: #E5AD36;
            color: #38291F;
            font-weight: 750;
            cursor: pointer;
            transition: .2s ease;
        }

        .vacante-fila-accion button:hover {
            background: #B77A16;
            border-color: #B77A16;
            color: #FFFFFF;
            transform: translateY(-1px);
        }

        .vacantes-vacias {
            padding: 30px 20px;
            text-align: center;
            border: 1px dashed #DCC9A9;
            border-radius: 15px;
            background: #FFF8E8;
            color: #827568;
        }

        .vacantes-vacias h3 {
            color: #38291F;
        }

        @media(max-width: 700px) {
            .vacante-fila {
                grid-template-columns: 55px minmax(0, 1fr);
                gap: 12px;
                padding: 15px;
            }

            .vacante-fila-logo {
                width: 52px;
                height: 52px;
            }

            .vacante-fila-info {
                min-width: 0;
            }

            .vacante-fila-accion {
                grid-column: 1 / -1;
                justify-content: flex-start;
            }

            .vacante-fila-accion button {
                width: 100%;
            }
        }
    `;

    document.head.appendChild(estilos);

    const lista = $("lista-vacantes");
    if (lista) {
        lista.className = "lista-vacantes";
    }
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

// NAVEGACIÓN PRINCIPAL
function irASeccion(id) {
    document.querySelectorAll(".tabs [data-tab]").forEach(boton => {
        boton.classList.toggle("active", boton.dataset.tab === id);
    });

    document.querySelectorAll("main.panel > .pane").forEach(seccion => {
        seccion.classList.toggle("active", seccion.id === id);
    });

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

    if (id === "vacantes" && !vacantesDisponibles.length) {
        buscarVacantes();
    }

    if (id === "empresas" && !empresasDisponibles.length) {
        cargarEmpresasDesdeVacantes();
    }
}

document.querySelectorAll(".tabs [data-tab]").forEach(boton => {
    boton.addEventListener("click", () => {
        irASeccion(boton.dataset.tab);
    });
});

// PESTAÑAS DEL EDITOR CV
function cambiarTabCV(id) {
    const modal = $("modal-cv");
    if (!modal) return;

    modal.querySelectorAll("[data-cv-tab]").forEach(boton => {
        boton.classList.toggle("active", boton.dataset.cvTab === id);
    });

    ["perfil", "experiencia", "formacion", "habilidades"].forEach(seccionId => {
        const seccion = $(seccionId);

        if (seccion) {
            seccion.classList.toggle("active", seccionId === id);
        }
    });
}

document.querySelectorAll("[data-cv-tab]").forEach(boton => {
    boton.addEventListener("click", () => {
        cambiarTabCV(boton.dataset.cvTab);
    });
});

// ABRIR EDITOR CV
function abrirEditorCV(seccion = "perfil") {
    const modal = $("modal-cv");
    if (!modal) return;

    modal.style.display = "flex";
    document.body.style.overflow = "hidden";

    cambiarTabCV(seccion);
}

// CERRAR EDITOR CV
function cerrarEditorCV() {
    const modal = $("modal-cv");
    if (!modal) return;

    modal.style.display = "none";
    document.body.style.overflow = "";
}

$("modal-cv")?.addEventListener("click", evento => {
    if (evento.target.id === "modal-cv") {
        cerrarEditorCV();
    }
});

// MODAL DE DETALLES
function abrirModal(contenido) {
    $("contenido-detalle").innerHTML = contenido;
    $("modal-detalle").style.display = "flex";
    document.body.style.overflow = "hidden";
}

function cerrarModal() {
    $("modal-detalle").style.display = "none";
    $("contenido-detalle").innerHTML = "";
    document.body.style.overflow = "";
}

$("modal-detalle")?.addEventListener("click", evento => {
    if (evento.target.id === "modal-detalle") {
        cerrarModal();
    }
});

// CERRAR MODALES CON ESCAPE
document.addEventListener("keydown", evento => {
    if (evento.key === "Escape") {
        if ($("modal-cv")?.style.display === "flex") {
            cerrarEditorCV();
        } else if ($("modal-detalle")?.style.display === "flex") {
            cerrarModal();
        }
    }
});

// ACTUALIZAR PROGRESO DEL PERFIL EN EL MENÚ
function actualizarProgresoSidebar() {
    const criterios = [
        Boolean(perfilActual?.nombres?.trim()),
        Boolean(perfilActual?.apellidos?.trim()),
        Boolean(perfilActual?.telefono?.trim()),
        Boolean(perfilActual?.direccion?.trim()),
        Boolean(perfilActual?.resumen_profesional?.trim()),
        Boolean(perfilActual?.foto_perfil),
        document.querySelectorAll("#mis-experiencias .item").length > 0,
        document.querySelectorAll("#mis-formaciones .item").length > 0,
        document.querySelectorAll("#mis-habilidades .item").length > 0
    ];

    const porcentaje = Math.round(
        criterios.filter(Boolean).length / criterios.length * 100
    );

    if ($("sidebar-porcentaje")) {
        $("sidebar-porcentaje").textContent = porcentaje + "%";
    }

    if ($("sidebar-barra-valor")) {
        $("sidebar-barra-valor").style.width = porcentaje + "%";
    }

    if ($("sidebar-progreso-texto")) {
        $("sidebar-progreso-texto").textContent =
            porcentaje === 100
                ? "¡Tu perfil está completo!"
                : "Completa los datos que faltan para fortalecer tu perfil.";
    }

    if ($("sidebar-visibilidad")) {
        const etiquetas = {
            empresas_registradas: "Visible para empresas registradas",
            solo_postulaciones: "Solo empresas donde te postules"
        };

        $("sidebar-visibilidad").textContent =
            "Visibilidad: " +
            (etiquetas[perfilActual?.visibilidad_cv] || "No configurada");
    }
}

// INICIAR PANEL
async function iniciar() {
    instalarEstilosVacantes();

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
            perfilActual = perfil;

            mostrarPerfil(perfil);

        } catch (error) {
            if (error.status === 404) {
                perfilExiste = false;
                perfilActual = null;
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

        actualizarEstadoCV();

    } catch (error) {
        msg(error.message);

        if (error.status === 401) {
            setTimeout(salir, 1500);
        }
    }
}

// ACTUALIZAR FOTOGRAFÍAS
function actualizarFotografias(ruta) {
    const imagen = rutaImagen(ruta);

    if ($("foto-preview")) {
        $("foto-preview").src = imagen;
    }

    if ($("foto-preview-form")) {
        $("foto-preview-form").src = imagen;
    }
}

// MOSTRAR PERFIL
function mostrarPerfil(perfil) {
    const formulario = $("form-perfil");

    if (!formulario) return;

    Object.keys(perfil).forEach(campo => {
        if (formulario.elements[campo]) {
            formulario.elements[campo].value = perfil[campo] ?? "";
        }
    });

    $("saludo").textContent =
        "Hola, " + (perfil.nombres || "") + " " + (perfil.apellidos || "");

    actualizarFotografias(perfil.foto_perfil);
    actualizarProgresoSidebar();
}

// COMPROBAR SI EL CV ESTÁ COMPLETO
function actualizarEstadoCV() {
    actualizarProgresoSidebar();

    if (!perfilExiste || !perfilActual) {
        mostrarInvitacionCV();
        return;
    }

    const tieneDatosPersonales =
        Boolean(perfilActual.nombres?.trim()) &&
        Boolean(perfilActual.apellidos?.trim()) &&
        Boolean(perfilActual.telefono?.trim()) &&
        Boolean(perfilActual.direccion?.trim()) &&
        Boolean(perfilActual.resumen_profesional?.trim());

    const tieneExperiencia =
        document.querySelectorAll("#mis-experiencias .item").length > 0;

    const tieneFormacion =
        document.querySelectorAll("#mis-formaciones .item").length > 0;

    const tieneHabilidades =
        document.querySelectorAll("#mis-habilidades .item").length > 0;

    const completo =
        tieneDatosPersonales &&
        tieneExperiencia &&
        tieneFormacion &&
        tieneHabilidades;

    if (!completo) {
        mostrarInvitacionCV();
    } else {
        $("invitacion-cv")?.remove();
    }
}

// INVITACIÓN PARA COMPLETAR CV
function mostrarInvitacionCV() {
    if ($("invitacion-cv")) return;

    const invitacion = document.createElement("div");

    invitacion.id = "invitacion-cv";
    invitacion.className = "modal-detalle";
    invitacion.style.display = "flex";
    invitacion.style.zIndex = "400";

    invitacion.innerHTML = `
        <div class="modal-contenido"
             style="max-width:520px;text-align:center">

            <div style="font-size:45px;margin-bottom:15px">📄</div>

            <span class="eyebrow">MEJORA TU PERFIL PROFESIONAL</span>

            <h2>¡Completa tu currículum!</h2>

            <p class="muted" style="line-height:1.7">
                Agrega tus datos personales, experiencia laboral,
                formación académica y habilidades para que las empresas
                puedan conocer mejor tu perfil.
            </p>

            <button class="btn btn-primary"
                onclick="document.getElementById('invitacion-cv').remove();abrirEditorCV('perfil')">
                Completar mi CV
            </button>

            <button class="btn btn-light"
                style="margin-left:8px"
                onclick="document.getElementById('invitacion-cv').remove()">
                Más tarde
            </button>
        </div>
    `;

    document.body.appendChild(invitacion);
}

// GUARDAR PERFIL
$("form-perfil").onsubmit = async evento => {
    evento.preventDefault();

    const datos = Object.fromEntries(new FormData(evento.target));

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

        perfilActual = {
            ...(perfilActual || {}),
            ...datos
        };

        $("saludo").textContent =
            "Hola, " + datos.nombres + " " + datos.apellidos;

        msg(resultado.mensaje || "Perfil guardado correctamente.");

        actualizarEstadoCV();

    } catch (error) {
        msg(error.message);
    }
};

// SELECCIONAR FOTOGRAFÍA
$("foto-file").onchange = evento => {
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
        actualizarFotografias(e.target.result);
    };

    lector.readAsDataURL(archivo);
};

// SUBIR FOTOGRAFÍA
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

        perfilActual = perfil;

        actualizarFotografias(
            perfil.foto_perfil
                ? rutaImagen(perfil.foto_perfil) + "?t=" + Date.now()
                : ""
        );

        actualizarEstadoCV();

        msg(resultado.mensaje || "Fotografía subida correctamente.");

    } catch (error) {
        msg("Error al subir fotografía: " + error.message);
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
        actualizarEstadoCV();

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

        actualizarProgresoSidebar();

    } catch (error) {
        $("mis-experiencias").innerHTML = "";
        actualizarProgresoSidebar();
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
        actualizarEstadoCV();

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

        actualizarProgresoSidebar();

    } catch (error) {
        $("mis-formaciones").innerHTML = "";
        actualizarProgresoSidebar();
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
        actualizarEstadoCV();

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

        actualizarProgresoSidebar();

    } catch (error) {
        $("mis-habilidades").innerHTML = "";
        actualizarProgresoSidebar();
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

// BUSCAR VACANTES
async function buscarVacantes() {
    const contenedor = $("lista-vacantes");

    if (!contenedor) return;

    instalarEstilosVacantes();

    const termino = $("q-vacante")?.value?.trim() || "";

    contenedor.innerHTML = `
        <div class="vacantes-vacias">
            Cargando oportunidades laborales...
        </div>
    `;

    try {
        const busqueda = encodeURIComponent(termino);

        const datos = await api("/vacantes?q=" + busqueda);

        vacantesDisponibles = Array.isArray(datos) ? datos : [];

        if (!vacantesDisponibles.length) {
            contenedor.innerHTML = `
                <div class="vacantes-vacias">
                    <h3>No encontramos vacantes</h3>
                    <p>
                        Prueba con otro término de búsqueda
                        o vuelve a consultar más tarde.
                    </p>
                </div>
            `;

            await cargarEmpresasDesdeVacantes();
            return;
        }

        contenedor.innerHTML = vacantesDisponibles.map(v => {
            const idVacante = Number(v.vacante_id);
            const idEmpresa = Number(v.empresa_id);

            const nombreEmpresa = v.empresa_nombre || "Empresa";
            const logo = rutaImagen(v.empresa_logo);

            const descripcion = v.descripcion || "Sin descripción disponible.";

            const resumen = descripcion.length > 150
                ? descripcion.substring(0, 150) + "..."
                : descripcion;

            return `
                <article class="vacante-fila">

                    ${
                        v.empresa_logo
                            ? `<img
                                class="vacante-fila-logo"
                                src="${esc(logo)}"
                                alt="Logo de ${esc(nombreEmpresa)}"
                                onerror="this.onerror=null;this.src='${imagenPredeterminada}'"
                            >`
                            : `<div class="vacante-fila-logo">TH</div>`
                    }

                    <div class="vacante-fila-info">

                        <h3>${esc(v.titulo || "Vacante disponible")}</h3>

                        <p class="vacante-fila-empresa">
                            ${esc(nombreEmpresa)}
                        </p>

                        <p class="vacante-fila-descripcion">
                            ${esc(resumen)}
                        </p>

                        <div class="vacante-fila-etiquetas">
                            <span>📍 ${esc(v.ubicacion || "Ubicación no indicada")}</span>
                            <span>💼 ${esc(v.modalidad || "Modalidad no indicada")}</span>
                            <span>▣ ${esc(v.tipo_empleo || "Tipo no indicado")}</span>
                        </div>

                        <p class="vacante-fila-salario">
                            <b>Salario:</b>
                            ${esc(salario(v.salario_min, v.salario_max))}
                        </p>

                    </div>

                    <div class="vacante-fila-accion">
                        <button
                            type="button"
                            onclick="verVacante(${idVacante})">
                            Ver vacante
                        </button>
                    </div>

                </article>
            `;
        }).join("");

        await cargarEmpresasDesdeVacantes();

    } catch (error) {
        contenedor.innerHTML = `
            <div class="vacantes-vacias">
                <h3>No se pudieron cargar las vacantes</h3>
                <p>${esc(error.message)}</p>
            </div>
        `;

        msg(error.message);
    }
}

// EMPRESAS A PARTIR DE LAS VACANTES
async function cargarEmpresasDesdeVacantes() {
    const empresas = new Map();

    vacantesDisponibles.forEach(v => {
        const id = Number(v.empresa_id);

        if (!id) return;

        if (!empresas.has(id)) {
            empresas.set(id, {
                id,
                nombre: v.empresa_nombre || "Empresa",
                logo: v.empresa_logo || "",
                ubicacion: v.ubicacion || "",
                cantidad: 0,
                vacantes: []
            });
        }

        const empresa = empresas.get(id);

        empresa.cantidad++;
        empresa.vacantes.push(v);

        if (!empresa.ubicacion && v.ubicacion) {
            empresa.ubicacion = v.ubicacion;
        }
    });

    empresasDisponibles = Array.from(empresas.values());

    mostrarEmpresas();
}

// MOSTRAR EMPRESAS EN FILAS
function mostrarEmpresas() {
    const contenedor = $("lista-empresas");

    if (!contenedor) return;

    if (!empresasDisponibles.length) {
        contenedor.innerHTML = `
            <div class="item">
                <p>No hay empresas disponibles para mostrar.</p>
                <small class="muted">
                    Las empresas aparecerán aquí cuando tengan vacantes publicadas.
                </small>
            </div>
        `;
        return;
    }

    contenedor.innerHTML = empresasDisponibles.map(e => {
        const logo = e.logo
            ? `<img
                class="empresa-fila-logo"
                src="${esc(rutaImagen(e.logo))}"
                alt="Logo de ${esc(e.nombre)}"
                onerror="this.onerror=null;this.src='${imagenPredeterminada}'"
            >`
            : `<div class="empresa-fila-logo"
                style="display:grid;place-items:center;font-weight:900">TH</div>`;

        return `
            <article class="empresa-fila">

                ${logo}

                <div class="empresa-fila-info">
                    <h3>${esc(e.nombre)}</h3>

                    <p>${esc(e.ubicacion || "Ubicación no indicada")}</p>

                    <p>
                        ${e.cantidad}
                        ${e.cantidad === 1
                            ? "vacante disponible"
                            : "vacantes disponibles"}
                    </p>
                </div>

                <div class="empresa-fila-accion">
                    <button
                        class="btn btn-primary"
                        type="button"
                        onclick="verEmpresa(${e.id})">
                        Ver empresa
                    </button>
                </div>

            </article>
        `;
    }).join("");
}

// VER DETALLES DE VACANTE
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

// VER PERFIL PÚBLICO DE EMPRESA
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
                        <article class="item">
                            <h4>${esc(v.titulo)}</h4>

                            <p>
                                ${esc(v.ubicacion || "Ubicación no indicada")}
                                ·
                                ${esc(v.modalidad || "Modalidad no indicada")}
                            </p>

                            <p>
                                ${esc((v.descripcion || "").substring(0,120))}
                            </p>

                            <p>
                                <b>Salario:</b>
                                ${esc(salario(v.salario_min, v.salario_max))}
                            </p>

                            <p>
                                <b>Requisitos:</b>
                                ${esc(v.requisitos || "No especificados")}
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

// ESTADOS DE POSTULACIONES
const etiquetasEstado = {
    recibida: "Postulado",
    en_revision: "En revisión",
    preseleccionada: "Finalista",
    rechazada: "No seleccionada",
    contratada: "Contratada"
};

// ESTADÍSTICAS
async function cargarEstadisticasPostulaciones() {
    try {
        const stats = await api("/candidatos/estadisticas-postulaciones");

        $("stat-postulado").textContent = stats.postulado ?? 0;
        $("stat-cv-visto").textContent = stats.cv_visto ?? 0;
        $("stat-en-proceso").textContent = stats.en_proceso ?? 0;
        $("stat-finalista").textContent = stats.finalista ?? 0;

        $("inicio-postulaciones").textContent = stats.postulado ?? 0;
        $("inicio-vistas").textContent = stats.cv_visto ?? 0;
        $("inicio-procesos").textContent = stats.en_proceso ?? 0;

    } catch (error) {
        console.error("No se pudieron cargar las estadísticas:", error);
    }
}

// MIS POSTULACIONES
async function cargarPostulaciones() {
    try {
        const datos = await api("/candidatos/mis-postulaciones");

        $("lista-postulaciones").innerHTML = datos.map(p => `
            <article class="item">
                <h3>${esc(p.titulo)}</h3>

                <b>${esc(p.empresa)}</b>

                <p>
                    <strong>Estado actual:</strong>
                    ${esc(etiquetasEstado[p.estado] || p.estado)}
                </p>

                <small>
                    Enviada:
                    ${esc(p.fecha_postulacion || "Fecha no disponible")}
                </small>

                <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)">
                    <b>Actividad del proceso</b>

                    ${(p.historial || []).map(h => `
                        <p style="margin:8px 0">
                            <strong>
                                ${esc(etiquetasEstado[h.estado_nuevo] || h.estado_nuevo)}
                            </strong>

                            <br>
                            <small>${esc(h.cambiado_en || "")}</small>

                            ${h.comentario
                                ? `<br><span class="muted">${esc(h.comentario)}</span>`
                                : ""}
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

// DESCARGAR CURRÍCULUM PDF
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