const API_BASE = "https://api.github.com";

let currentUsername = "octocat";
let authToken = localStorage.getItem("gh_token") || "";
let allRepos = [];
let activeRepo = null;

// DOM Elements
const reposView = document.getElementById("repos-view");
const repoDetailView = document.getElementById("repo-detail-view");
const detailTab = document.getElementById("detail-tab");

// Helper: Build Headers with Optional Token
function getHeaders() {
  const headers = {
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  return headers;
}

// 1. Load User Profile & Repositories
async function loadUserProfile(username) {
  try {
    const endpoint = username === "me" ? `${API_BASE}/user` : `${API_BASE}/users/${username}`;
    const res = await fetch(endpoint, { headers: getHeaders() });
    if (!res.ok) throw new Error("User not found or invalid token");

    const user = await res.json();
    currentUsername = user.login;

    document.getElementById("avatar").src = user.avatar_url;
    document.getElementById("name").textContent = user.name || user.login;
    document.getElementById("username").textContent = `@${user.login}`;
    document.getElementById("bio").textContent = user.bio || "No bio provided.";
    document.getElementById("followers").textContent = user.followers;
    document.getElementById("following").textContent = user.following;
    document.getElementById("location").textContent = user.location ? `📍 ${user.location}` : "";
    document.getElementById("company").textContent = user.company ? `🏢 ${user.company}` : "";
    document.getElementById("blog").textContent = user.blog ? `🔗 ${user.blog}` : "";

    loadRepositories(user.login, username === "me");
  } catch (err) {
    alert(err.message);
  }
}

// 2. Fetch User Repositories (includes private repos if authenticated as "me")
async function loadRepositories(username, isAuthenticatedUser = false) {
  const endpoint = isAuthenticatedUser
    ? `${API_BASE}/user/repos?sort=updated&per_page=100`
    : `${API_BASE}/users/${username}/repos?sort=updated&per_page=100`;

  const res = await fetch(endpoint, { headers: getHeaders() });
  allRepos = await res.json();
  document.getElementById("repo-count").textContent = allRepos.length;
  renderRepoList(allRepos);
}

// 3. Render Repository Cards
function renderRepoList(repos) {
  showMainList();
  reposView.innerHTML = "";

  if (!repos.length) {
    reposView.innerHTML = `<p class="muted">No repositories found.</p>`;
    return;
  }

  repos.forEach((repo) => {
    const card = document.createElement("div");
    card.className = "repo-card";
    card.innerHTML = `
      <div>
        <a class="repo-title" data-repo="${repo.name}">${repo.name}</a>
        <span class="badge">${repo.private ? "Private" : "Public"}</span>
        <p class="muted" style="margin-top:6px;">${repo.description || "No description"}</p>
        <div class="repo-meta">
          <span>● ${repo.language || "Plain Text"}</span>
          <span>⭐ ${repo.stargazers_count}</span>
          <span>🍴 ${repo.forks_count}</span>
          <span>Updated ${new Date(repo.updated_at).toLocaleDateString()}</span>
        </div>
      </div>
      <button class="btn-secondary open-repo-btn" data-repo="${repo.name}">Open</button>
    `;
    reposView.appendChild(card);
  });

  document.querySelectorAll(".repo-title, .open-repo-btn").forEach((el) => {
    el.addEventListener("click", (e) => {
      const repoName = e.target.getAttribute("data-repo");
      const repoObj = allRepos.find((r) => r.name === repoName);
      if (repoObj) openRepositoryDetail(repoObj);
    });
  });
}

// 4. Create a New Repository
document.getElementById("create-repo-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!authToken) {
    alert("Please click 'Set Token' and enter a GitHub Personal Access Token first.");
    return;
  }

  const payload = {
    name: document.getElementById("new-repo-name").value.trim(),
    description: document.getElementById("new-repo-desc").value.trim(),
    private: document.getElementById("new-repo-private").checked,
    auto_init: document.getElementById("new-repo-readme").checked,
  };

  try {
    const res = await fetch(`${API_BASE}/user/repos`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Failed to create repository");

    closeModals();
    document.getElementById("create-repo-form").reset();
    alert(`Repository "${data.name}" created successfully!`);
    loadUserProfile("me");
  } catch (err) {
    alert(`Error: ${err.message}`);
  }
});

// 5. Open Repository Detail (Files, Issues, Star Toggle)
async function openRepositoryDetail(repo) {
  activeRepo = repo;
  reposView.style.display = "none";
  document.getElementById("filter-bar").style.display = "none";
  repoDetailView.style.display = "block";
  detailTab.style.display = "inline-block";

  document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
  detailTab.classList.add("active");
  document.getElementById("detail-repo-name").textContent = `${repo.owner.login} / ${repo.name}`;

  loadRepoFiles(repo.owner.login, repo.name);
  loadRepoIssues(repo.owner.login, repo.name);
  checkIfStarred(repo.owner.login, repo.name);
}

// Fetch Repository Root Files
async function loadRepoFiles(owner, repoName) {
  const fileList = document.getElementById("file-list");
  fileList.innerHTML = `<li class="muted">Loading files...</li>`;

  const res = await fetch(`${API_BASE}/repos/${owner}/${repoName}/contents`, {
    headers: getHeaders(),
  });

  if (!res.ok) {
    fileList.innerHTML = `<li class="muted">Repository is empty.</li>`;
    return;
  }

  const files = await res.json();
  fileList.innerHTML = files
    .map(
      (f) =>
        `<li>${f.type === "dir" ? "📁" : "📄"} <a href="${f.html_url}" target="_blank" style="color:var(--text-main);text-decoration:none;">${f.name}</a></li>`
    )
    .join("");
}

// Fetch & Create Repository Issues
async function loadRepoIssues(owner, repoName) {
  const issueList = document.getElementById("issue-list");
  issueList.innerHTML = `<li class="muted">Loading issues...</li>`;

  const res = await fetch(`${API_BASE}/repos/${owner}/${repoName}/issues?state=open`, {
    headers: getHeaders(),
  });
  const issues = await res.json();

  if (!issues.length) {
    issueList.innerHTML = `<li class="muted">No open issues.</li>`;
    return;
  }

  issueList.innerHTML = issues
    .map((issue) => `<li>🟢 <strong>#${issue.number}</strong> ${issue.title}</li>`)
    .join("");
}

document.getElementById("new-issue-toggle").addEventListener("click", () => {
  const form = document.getElementById("new-issue-form");
  form.style.display = form.style.display === "none" ? "flex" : "none";
});

document.getElementById("new-issue-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!authToken) return alert("Set a Personal Access Token first to open issues.");

  const title = document.getElementById("issue-title").value;
  const body = document.getElementById("issue-body").value;

  const res = await fetch(`${API_BASE}/repos/${activeRepo.owner.login}/${activeRepo.name}/issues`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ title, body }),
  });

  if (res.ok) {
    document.getElementById("new-issue-form").reset();
    document.getElementById("new-issue-form").style.display = "none";
    loadRepoIssues(activeRepo.owner.login, activeRepo.name);
  } else {
    alert("Failed to create issue.");
  }
});

// Star / Unstar Repository
async function checkIfStarred(owner, repoName) {
  const starBtn = document.getElementById("star-toggle-btn");
  if (!authToken) {
    starBtn.textContent = "☆ Star (Login Required)";
    return;
  }

  const res = await fetch(`${API_BASE}/user/starred/${owner}/${repoName}`, {
    headers: getHeaders(),
  });
  const isStarred = res.status === 204;
  starBtn.textContent = isStarred ? "★ Unstar" : "☆ Star";

  starBtn.onclick = async () => {
    const method = isStarred ? "DELETE" : "PUT";
    await fetch(`${API_BASE}/user/starred/${owner}/${repoName}`, {
      method,
      headers: getHeaders(),
    });
    checkIfStarred(owner, repoName);
  };
}

// Navigation, Filtering & Modals
function showMainList() {
  reposView.style.display = "block";
  document.getElementById("filter-bar").style.display = "block";
  repoDetailView.style.display = "none";
  detailTab.style.display = "none";
}

document.getElementById("back-to-repos").addEventListener("click", () => {
  document.querySelector('[data-tab="repos"]').click();
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", async () => {
    const target = tab.getAttribute("data-tab");
    if (target === "repo-detail") return;

    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");

    if (target === "repos") {
      renderRepoList(allRepos);
    } else if (target === "starred") {
      const res = await fetch(`${API_BASE}/users/${currentUsername}/starred`, {
        headers: getHeaders(),
      });
      const starred = await res.json();
      renderRepoList(starred);
    }
  });
});

document.getElementById("repo-filter").addEventListener("input", (e) => {
  const term = e.target.value.toLowerCase();
  const filtered = allRepos.filter((r) => r.name.toLowerCase().includes(term));
  renderRepoList(filtered);
});

document.getElementById("search-btn").addEventListener("click", () => {
  const val = document.getElementById("search-user-input").value.trim();
  if (val) loadUserProfile(val);
});

// Modal Controls
document.getElementById("new-repo-modal-btn").addEventListener("click", () => {})
