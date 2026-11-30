
const API = "http://127.0.0.1:8000";

let token = localStorage.getItem("th_token") || localStorage.getItem("ct_token") || "";
if (token) localStorage.setItem("th_token", token);

// Mostrar mensajes
function toast(msg) {
    const el = document.getElementById("toast");

    el.textContent = msg;
    el.style.display = "block";

    setTimeout(() => {
        el.style.display = "none";
    }, 3500);
}

// Abrir formularios
function mostrar(tipo, rol = "candidato") {
    const box = document.getElementById("modal-contenido");

    if (tipo === "login") {
        box.innerHTML = `
            <span class="eyebrow">QUÉ BUENO TENERTE DE VUELTA</span>
            <h2>Iniciar sesión</h2>

            <form id="form-login">
                <div class="field">
                    <label>Correo electrónico</label>
                    <input name="correo" type="email" required>
                </div>

                <div class="field">
                    <label>Contraseña</label>
                    <input name="password" type="password" required>
                </div>

                <button class="btn btn-primary" type="submit">
                    Entrar a mi cuenta
                </button>
            </form>
        `;

        document.getElementById("form-login").onsubmit = login;

    } else {
        box.innerHTML = `
            <span class="eyebrow">ÚNETE A LA COMUNIDAD</span>
            <h2>Crear una cuenta</h2>

            <form id="form-reg">
                <div class="field">
                    <label>Tipo de cuenta</label>

                    <select name="rol" required>
                        <option value="${rol}">
                            ${rol === "empresa" ? "Empresa" : "Candidato"}
                        </option>

                        <option value="${rol === "empresa" ? "candidato" : "empresa"}">
                            ${rol === "empresa" ? "Candidato" : "Empresa"}
                        </option>
                    </select>
                </div>

                <div class="field">
                    <label>Correo electrónico</label>
                    <input name="correo" type="email" required>
                </div>

                <div class="field">
                    <label>Contraseña (mínimo 8 caracteres)</label>
                    <input
                        name="password"
                        type="password"
                        minlength="8"
                        required
                    >
                </div>

                <button class="btn btn-primary" type="submit">
                    Crear mi cuenta
                </button>
            </form>
        `;

        document.getElementById("form-reg").onsubmit = registro;
    }

    document.getElementById("modal").classList.remove("hidden");
}

// Cerrar formularios
function cerrar() {
    document.getElementById("modal").classList.add("hidden");
}

// Registrar usuario
async function registro(e) {
    e.preventDefault();

    const d = Object.fromEntries(new FormData(e.target));

    try {
        const r = await fetch(API + "/auth/registro", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(d)
        });

        const j = await r.json();

        if (!r.ok) {
            throw Error(j.detail || "No se pudo registrar");
        }

        toast(j.mensaje || "Cuenta creada correctamente.");

        mostrar("login");

    } catch (x) {
        toast(x.message);
    }
}

// Iniciar sesión
async function login(e) {
    e.preventDefault();

    const d = Object.fromEntries(new FormData(e.target));

    try {
        const r = await fetch(API + "/auth/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(d)
        });

        const j = await r.json();

        if (!r.ok) {
            throw Error(j.detail || "No se pudo iniciar sesión");
        }

        token = j.access_token;

        localStorage.setItem("th_token", token);

        cerrar();

        if (j.usuario && j.usuario.rol === "admin") {
            window.location.href = "admin.html";
            return;
        }
        if (j.usuario && j.usuario.rol === "empresa") {
            window.location.href = "empresa.html";
            return;
        }
        if (j.usuario && j.usuario.rol === "candidato") {
            window.location.href = "candidato.html";
            return;
        }
        toast("Sesión iniciada correctamente.");

    } catch (x) {
        toast(x.message);
    }
}


// Cargar vacantes
async function cargarVacantes() {
    const cont = document.getElementById("vacantes-lista");

    cont.innerHTML = `
        <p class="muted">Buscando oportunidades...</p>
    `;

    const q = document.getElementById("buscar").value.trim();

    try {
        const r = await fetch(
            API + "/vacantes?q=" + encodeURIComponent(q)
        );

        if (!r.ok) {
            throw Error("No se pudieron cargar las vacantes.");
        }

        const rows = await r.json();

        if (!rows.length) {
            cont.innerHTML = `
                <p class="muted">
                    Aún no hay vacantes publicadas. Vuelve pronto.
                </p>
            `;
            return;
        }

        // Mezclar aleatoriamente las vacantes
        const vacantesAleatorias = [...rows];

        for (let i = vacantesAleatorias.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));

            [vacantesAleatorias[i], vacantesAleatorias[j]] =
                [vacantesAleatorias[j], vacantesAleatorias[i]];
        }

        // Mostrar únicamente 3 vacantes
        const vacantesMostrar = vacantesAleatorias.slice(0, 3);

        cont.innerHTML = vacantesMostrar.map(v => `
            <article class="job">

                <span class="tag">
                    ${esc(v.modalidad || "Oportunidad")}
                </span>

                <h3>${esc(v.titulo)}</h3>

                <p>
                    <b>${esc(v.empresa_nombre)}</b>
                </p>

                <p class="job-salary">
                    <b>${salarioVacante(v.salario_min, v.salario_max)}</b>
                </p>

                <p>
                    ${esc((v.descripcion || "").slice(0, 125))}
                    ${(v.descripcion || "").length > 125 ? "…" : ""}
                </p>

                <div class="job-foot">

                    <span>
                        ⌖ ${esc(v.ubicacion || "Por definir")}
                    </span>

                    <button
          class="btn-ver-postular"
             onclick="postular(${Number(v.vacante_id)})"
            >
              Ver vacante
             <span class="flecha">→</span>
            </button>

                </div>
            </article>
        `).join("");

    } catch (e) {
        console.error(e);

        cont.innerHTML = `
            <p class="muted">
                No se pudo conectar con la API.
                Inicia el servidor para cargar las vacantes.
            </p>
        `;
    }
}

// Postularse a una vacante
async function postular(id) {

    if (!token) {
        mostrar("login");
        toast("Inicia sesión para postularte.");
        return;
    }

    try {
        const r = await fetch(
            API + `/vacantes/${id}/postular`,
            {
                method: "POST",
                headers: {
                    "Authorization": "Bearer " + token,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    carta_presentacion: "Me interesa esta oportunidad."
                })
            }
        );

        const j = await r.json();

        if (!r.ok) {
            throw Error(j.detail || "No se pudo realizar la postulación");
        }

        toast(j.mensaje || "Postulación enviada correctamente.");

    } catch (e) {
        toast(e.message);
    }
}

// Mostrar salario en lempiras
function salarioVacante(min, max) {
    const formato = n => "L " + Number(n).toLocaleString("es-HN", {maximumFractionDigits: 2});
    if (min == null && max == null) return "Salario no especificado";
    if (min != null && max != null) return `${formato(min)} - ${formato(max)}`;
    if (min != null) return `Desde ${formato(min)}`;
    return `Hasta ${formato(max)}`;
}

// Evitar que el contenido ingresado se interprete como HTML
function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));
}

// Cerrar modal al hacer clic fuera del formulario
document.getElementById("modal").addEventListener("click", e => {
    if (e.target.id === "modal") {
        cerrar();
    }
});

// Cargar vacantes al abrir la página
cargarVacantes();
