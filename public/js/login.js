const loginForm = document.getElementById("loginForm");
const message = document.getElementById("message");

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    try {
        const response = await fetch("/api/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email,
                password
            })
        });

        const data = await response.json();

        if (response.ok) {

            // Save logged-in user's information
            localStorage.setItem(
                "cloudvaultUser",
                JSON.stringify(data.user)
            );

            message.textContent = data.message;
            message.style.color = "green";

            setTimeout(() => {
                window.location.href = "/dashboard";
            }, 700);

        } else {

            message.textContent = data.message;
            message.style.color = "red";
        }

    } catch (error) {

        console.error(error);

        message.textContent =
            "Something went wrong.";

        message.style.color = "red";
    }
});