import React, { useEffect } from "react";
import "./App.css";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import BottomNav from "./components/BottomNav";
import Home from "./pages/Home";
import PostItem from "./pages/PostItem";
import ItemDetails from "./pages/ItemDetails";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ResetPassword from "./pages/ResetPassword";
import Profile from "./pages/Profile";
import AdminPage from "./pages/AdminPage";
import SellerProfile from "./pages/SellerProfile";
import Subscribe from "./pages/Subscribe";
import Advertise from "./pages/Advertise";
import { BrowserRouter as Router, Routes, Route, useNavigate } from "react-router-dom";
import { supabase } from "./supabase";

function AuthRedirectHandler() {
    const nav = useNavigate();

    useEffect(() => {
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
            if (event === "PASSWORD_RECOVERY") {
                nav("/reset-password");
            }
        });
        return () => subscription.unsubscribe();
    }, [nav]);

    return null;
}

function App() {
    return (
        <Router>
            <AuthRedirectHandler />
            <div className="app-container min-h-screen flex flex-col bg-[#f9fffb] dark:bg-[#111827]">
                <Navbar />
                <main className="content flex-1">
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/post" element={<PostItem />} />
                        <Route path="/item/:id" element={<ItemDetails />} />
                        <Route path="/login" element={<Login />} />
                        <Route path="/signup" element={<Signup />} />
                        <Route path="/reset-password" element={<ResetPassword />} />
                        <Route path="/profile" element={<Profile />} />
                        <Route path="/subscribe" element={<Subscribe />} />
                        <Route path="/seller/:sellerId" element={<SellerProfile />} />
                        <Route path="/admin" element={<AdminPage />} />
                        <Route path="/advertise" element={<Advertise />} />
                    </Routes>
                </main>
                <Footer />
                <BottomNav />
            </div>
        </Router>
    );
}

export default App;