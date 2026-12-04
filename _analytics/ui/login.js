const form = document.querySelector("#login");
const notice = document.querySelector("#notice");
form.addEventListener("submit", async event => {
  event.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  notice.textContent = "";
  try {
    const response = await fetch("/api/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: new FormData(form).get("password") }),
    });
    if (!response.ok) throw new Error((await response.json()).error);
    location.replace(new URLSearchParams(location.search).get("next") === "development" ? "/admin/development" : "/admin");
  } catch (error) {
    notice.textContent = error.message || "登录失败，请稍后再试。";
    button.disabled = false;
  }
});
