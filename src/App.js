import React, { lazy, Suspense, useEffect } from "react";
import "./App.css";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import BottomNav from "./components/BottomNav";
import { BrowserRouter as Router, Routes, Route, useNavigate } from "react-router-dom";
import { supabase } from "./supabase";

const Home = lazy(() => import("./pages/Home"));
const PostItem = lazy(() => import("./pages/PostItem"));
const ItemDetails = lazy(() => import("./pages/ItemDetails"));
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Profile = lazy(() => import("./pages/Profile"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const SellerProfile = lazy(() => import("./pages/SellerProfile"));
const Subscribe = lazy(() => import("./pages/Subscribe"));
const Advertise = lazy(() => import("./pages/Advertise"));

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
                    <Suspense
                        fallback={
                            <div className="py-20 text-center text-sm font-semibold text-gray-500" role="status">
                                Loading page...
                            </div>
                        }
                    >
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
                    </Suspense>
                </main>
                <Footer />
                <BottomNav />
            </div>
        </Router>
    );
}

export default App;