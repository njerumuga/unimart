import React from "react";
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
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";

function App() {
    return (
        <Router>
            <div className="app-container min-h-screen flex flex-col bg-[#f9fffb] dark:bg-[#111827]">
                <Navbar />
                <main className="content flex-1">
                    <Routes>
                        {/* Public routes */}
                        <Route path="/" element={<Home />} />
                        <Route path="/post" element={<PostItem />} />
                        <Route path="/item/:id" element={<ItemDetails />} />
                        <Route path="/login" element={<Login />} />
                        <Route path="/signup" element={<Signup />} />
                        <Route path="/reset-password" element={<ResetPassword />} />
                        <Route path="/profile" element={<Profile />} />
                        <Route path="/subscribe" element={<Subscribe />} />

                        {/* Seller Profile route */}
                        <Route path="/seller/:sellerId" element={<SellerProfile />} />

                        {/* Admin-only route */}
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