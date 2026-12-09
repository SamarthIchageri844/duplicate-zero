"""Admin Login Page UI and shared brand styling for DuplicateZero."""

from __future__ import annotations

from datetime import datetime, timezone

import streamlit as st

from admin_config import (
    ASSETS_LOGO_PATH,
    authenticate_admin,
    create_remember_token,
    init_auth_state,
    logout_admin,
)


def inject_brand_styles() -> None:
    """Apply Playfair Display, Pacifico, Poppins typography and rounded card polish."""
    st.html(
        """
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Pacifico&family=Playfair+Display:wght@600;700&family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
        <style>
          html, body, .stApp {
            background-color: #F7F5E9;
            font-family: 'Poppins', sans-serif;
            color: #242B1E;
          }
          h1, h2, h3 {
            font-family: 'Playfair Display', serif !important;
            color: #242B1E;
          }
          .dz-brand-script {
            font-family: 'Pacifico', cursive;
            color: #526344;
            font-size: 1.05rem;
            letter-spacing: 0.02em;
          }
          .st-key-login_card {
            background-color: #FFFFFF;
            border-radius: 22px !important;
            border: 1px solid #DDE5D3 !important;
            box-shadow: 0 18px 45px rgba(82, 99, 68, 0.12) !important;
            padding: 1.75rem 1.75rem 1.5rem 1.75rem !important;
            transition: transform 0.2s ease, box-shadow 0.2s ease;
          }
          .st-key-login_card:hover {
            box-shadow: 0 22px 52px rgba(69, 86, 56, 0.16) !important;
          }
          .st-key-dash_card_0,
          .st-key-dash_card_1,
          .st-key-dash_card_2,
          .st-key-dash_card_3,
          .st-key-dash_card_4,
          .st-key-profile_card,
          .st-key-activity_card,
          .st-key-summary_card {
            background-color: #FFFFFF;
            border-radius: 18px !important;
            border: 1px solid #DDE5D3 !important;
            box-shadow: 0 10px 28px rgba(82, 99, 68, 0.08) !important;
            transition: transform 0.18s ease, box-shadow 0.18s ease;
          }
          .st-key-dash_card_0:hover,
          .st-key-dash_card_1:hover,
          .st-key-dash_card_2:hover,
          .st-key-dash_card_3:hover,
          .st-key-dash_card_4:hover {
            transform: translateY(-2px);
            box-shadow: 0 14px 32px rgba(69, 86, 56, 0.13) !important;
          }
          .st-key-login_submit button,
          .st-key-dashboard_logout button,
          .st-key-sidebar_logout button,
          .st-key-open_scanner_btn button {
            border-radius: 12px !important;
            font-weight: 600 !important;
            transition: background-color 0.2s ease, transform 0.15s ease !important;
          }
          .st-key-login_submit button:hover,
          .st-key-open_scanner_btn button:hover {
            background-color: #455638 !important;
            transform: translateY(-1px);
          }
        </style>
        """
    )


def render_login_page() -> None:
    """Render the responsive, minimalist DuplicateZero Admin Login interface."""
    inject_brand_styles()

    st.space("small")
    _, center_col, _ = st.columns([1, 1.35, 1])

    with center_col:
        with st.container(border=True, key="login_card"):
            # Brand header with logo, Playfair Display title & Pacifico tagline
            logo_col, title_col = st.columns([0.24, 0.76], vertical_alignment="center")
            with logo_col:
                if ASSETS_LOGO_PATH.exists():
                    st.image(
                        str(ASSETS_LOGO_PATH),
                        width=76,
                        alt="DuplicateZero emblem in olive green and cream",
                    )
            with title_col:
                st.markdown("# DuplicateZero")
                st.html('<p class="dz-brand-script">Smart Photo Cleaner &amp; Storage Optimizer</p>')

            st.caption("Sign in with your administrator credentials stored in Streamlit secrets.")
            st.divider()

            email = st.text_input(
                "Admin email",
                placeholder="admin@duplicatezero.local",
                key="login_email",
            )

            show_pw = st.checkbox(
                "Show password",
                value=False,
                key="login_show_password",
            )
            password = st.text_input(
                "Password",
                type="default" if show_pw else "password",
                placeholder="Enter administrator password",
                key="login_password",
            )

            remember_me = st.checkbox(
                "Remember me on this browser (7 days)",
                value=False,
                key="login_remember_me",
            )

            if st.session_state.get("auth_error"):
                st.error(
                    st.session_state["auth_error"],
                    title="Invalid login credentials",
                    icon=":material/error:",
                )

            login_clicked = st.button(
                "Log in",
                type="primary",
                icon=":material/login:",
                width="stretch",
                key="login_submit",
            )

            if login_clicked:
                try:
                    valid, profile = authenticate_admin(email=email, password=password)
                except KeyError:
                    st.session_state["auth_error"] = (
                        "Admin credentials are not configured yet. Create .streamlit/secrets.toml first."
                    )
                    st.rerun()
                    return

                if valid and profile is not None:
                    st.session_state["authenticated"] = True
                    st.session_state["admin_profile"] = profile
                    st.session_state["login_time"] = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
                    st.session_state["remember_me_active"] = bool(remember_me)
                    st.session_state["auth_error"] = ""

                    if remember_me:
                        st.query_params["dz_session"] = create_remember_token(profile["email"])
                    elif "dz_session" in st.query_params:
                        del st.query_params["dz_session"]

                    st.rerun()
                else:
                    st.session_state["auth_error"] = (
                        "Invalid email or password. Please verify your credentials and try again."
                    )
                    st.rerun()

            st.space("small")
            st.info(
                "Protected by PBKDF2-HMAC-SHA256 password hashing and Streamlit secrets.",
                icon=":material/verified_user:",
            )


if __name__ == "__main__":
    st.set_page_config(
        page_title="DuplicateZero – Admin Login",
        page_icon=":material/lock:",
        layout="wide",
    )
    init_auth_state()
    if not st.session_state["authenticated"]:
        render_login_page()
    else:
        inject_brand_styles()
        profile = st.session_state.get("admin_profile") or {}
        st.success(
            f"Signed in as {profile.get('email', 'Admin')}.",
            title="Authentication active",
            icon=":material/verified_user:",
        )
        if st.button("Logout", icon=":material/logout:", key="standalone_logout"):
            logout_admin()
            st.rerun()