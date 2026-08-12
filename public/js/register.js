const registerForm = document.getElementById("registerForm");
const message = document.getElementById("message");

registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = document.getElementById("name").value;
    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    try {
        const response = await fetch("/api/register", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                name,
                email,
                password
            })
        });

        const data = await response.json();

        if (response.ok) {
            message.textContent = data.message;
            message.style.color = "green";

            registerForm.reset();

            setTimeout(() => {
                window.location.href = "/login";
            }, 1500);
        } else {
            message.textContent = data.message;
            message.style.color = "red";
        }

    } catch (error) {
        console.error(error);
        message.textContent = "Something went wrong.";
        message.style.color = "red";
    }
});